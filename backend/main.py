from __future__ import annotations

import asyncio
import base64
import json
import os
from pathlib import Path
import sys
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[1]
SHARED_DIR = Path(__file__).resolve().parent / "_shared"
for _candidate in (SHARED_DIR, ROOT_DIR):
    if (_candidate / "contracts").exists() and str(_candidate) not in sys.path:
        sys.path.insert(0, str(_candidate))

from dotenv import load_dotenv
from fastapi import (
    FastAPI,
    File,
    Form,
    Header,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
import httpx
from pydantic import BaseModel, Field, TypeAdapter

from auth import (
    AuthEventHub,
    AuthStore,
    get_firebase_web_config,
    verify_firebase_id_token,
)
from contracts.module_spec import SocratesToolCall, ThemePalette, UnifiedModuleSpec
from ingest.llm_client import call_llm_json
from ingest.pipeline import run_ingest_pipeline
from ingest.repair import repair_sandpack_code
from verify.math_verifier import verify_module_math

load_dotenv()
load_dotenv(ROOT_DIR / "web" / ".env.local", override=False)

_ROOT_FIXTURES = ROOT_DIR / "fixtures"
_SHARED_FIXTURES = SHARED_DIR / "fixtures"
FIXTURES_DIR = _ROOT_FIXTURES if _ROOT_FIXTURES.exists() else _SHARED_FIXTURES
TOOL_LIST_ADAPTER = TypeAdapter(list[SocratesToolCall])
auth_store = AuthStore()
auth_hub = AuthEventHub()

app = FastAPI(
    title="Socrates 3D Lab API",
    version="0.2.0",
    description="Real-time Auth, Multimodal Textbook-to-Lab Ingestion, SymPy Math Verification & Socrates Voice Proxy",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class RepairRequest(BaseModel):
    module_spec: UnifiedModuleSpec
    code: str
    error: str
    stack: str = ""


class IngestJsonRequest(BaseModel):
    topic_prompt: str = "Projectile motion with complementary angles"
    image_base64: str | None = None
    grade: int | None = None


class SocratesTurnRequest(BaseModel):
    student_text: str
    system_prompt: str
    module_spec: UnifiedModuleSpec
    lab_params: dict[str, float]


class VoiceSessionRequest(BaseModel):
    instructions: str


class VoiceSpeakRequest(BaseModel):
    text: str
    voice: str = "nova"


class RemixThemeRequest(BaseModel):
    subject: str
    title: str
    current_palette: ThemePalette | None = None


class CheckIdentifierRequest(BaseModel):
    identifier: str


class RegisterRequest(BaseModel):
    full_name: str = ""
    identifier: str
    password: str = Field(min_length=6)
    grade: int | None = None


class LoginRequest(BaseModel):
    identifier: str
    password: str


class GoogleAuthVerifyRequest(BaseModel):
    id_token: str | None = None
    access_token: str | None = None


class FirebaseAuthVerifyRequest(BaseModel):
    id_token: str


class ProfileUpdateRequest(BaseModel):
    selected_grade: int


class ProgressUpdateRequest(BaseModel):
    module_id: str
    node_id: str
    status: str
    evidence_quote: str | None = None


def _extract_bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise HTTPException(status_code=401, detail="Missing Authorization Bearer token")
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(status_code=401, detail="Invalid Authorization header")
    return parts[1].strip()


def _require_session(authorization: str | None) -> tuple[str, dict[str, Any]]:
    token = _extract_bearer_token(authorization)
    session = auth_store.verify_session(token)
    if session is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid")
    return token, session


@app.get("/health")
@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/auth/config")
def get_auth_config() -> dict[str, Any]:
    client_id = (
        os.getenv("GOOGLE_CLIENT_ID")
        or os.getenv("NEXT_PUBLIC_GOOGLE_CLIENT_ID")
        or ""
    ).strip()
    fb = get_firebase_web_config()
    return {
        "auth_mode": "firebase" if fb["enabled"] else "credentials_realtime",
        "firebase_enabled": fb["enabled"],
        "firebase_config": fb["config"],
        "google_oauth_enabled": bool(client_id) or fb["enabled"],
        "google_client_id": client_id,
        "modes": (
            ["firebase_google", "firebase_email", "credentials"]
            if fb["enabled"]
            else ["google_oauth", "credentials"]
        ),
        "realtime_stream": True,
    }


@app.post("/api/auth/check-identifier")
def check_identifier_endpoint(req: CheckIdentifierRequest) -> dict[str, Any]:
    if not req.identifier.strip():
        raise HTTPException(status_code=400, detail="Identifier is required")
    return auth_store.check_identifier(req.identifier)


@app.post("/api/auth/register")
def register_endpoint(req: RegisterRequest) -> dict[str, Any]:
    try:
        session = auth_store.register_credentials(
            full_name=req.full_name,
            identifier=req.identifier,
            password=req.password,
            grade=req.grade,
        )
    except KeyError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    auth_hub.publish(
        session["user"]["id"],
        "session_verified",
        {
            "selected_grade": session["selected_grade"],
            "progress": session["progress"],
        },
    )
    return session


@app.post("/api/auth/login")
def login_endpoint(req: LoginRequest) -> dict[str, Any]:
    try:
        session = auth_store.login_credentials(req.identifier, req.password)
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc

    auth_hub.publish(
        session["user"]["id"],
        "session_verified",
        {
            "selected_grade": session["selected_grade"],
            "progress": session["progress"],
        },
    )
    return session


@app.post("/api/auth/google")
async def verify_google_token(req: GoogleAuthVerifyRequest) -> dict[str, Any]:
    """Verifies a live Google ID token or OAuth2 access token and creates a real session."""
    id_token = (req.id_token or "").strip()
    access_token = (req.access_token or "").strip()
    if not id_token and not access_token:
        raise HTTPException(status_code=400, detail="Missing id_token")

    payload: dict[str, Any]
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            if id_token:
                resp = await client.get(
                    "https://oauth2.googleapis.com/tokeninfo",
                    params={"id_token": id_token},
                )
            else:
                resp = await client.get(
                    "https://www.googleapis.com/oauth2/v3/userinfo",
                    headers={"Authorization": f"Bearer {access_token}"},
                )
            if resp.status_code != 200:
                raise HTTPException(status_code=401, detail="Invalid Google token")
            payload = resp.json()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Google token verification unavailable") from exc

    expected_aud = (
        os.getenv("GOOGLE_CLIENT_ID")
        or os.getenv("NEXT_PUBLIC_GOOGLE_CLIENT_ID")
        or ""
    ).strip()
    if id_token and expected_aud and payload.get("aud") != expected_aud:
        raise HTTPException(status_code=401, detail="Google client audience mismatch")

    email = payload.get("email")
    if not email:
        raise HTTPException(status_code=401, detail="Google account missing email")

    session = auth_store.upsert_google_user(
        email=email,
        name=payload.get("name") or email.split("@")[0],
        google_sub=str(payload.get("sub") or ""),
        avatar_url=payload.get("picture"),
    )
    auth_hub.publish(
        session["user"]["id"],
        "session_verified",
        {
            "selected_grade": session["selected_grade"],
            "progress": session["progress"],
        },
    )
    return session


@app.post("/api/auth/firebase")
async def verify_firebase_auth(req: FirebaseAuthVerifyRequest) -> dict[str, Any]:
    """Cryptographically verifies a Firebase Auth ID token and creates a synced session."""
    token = req.id_token.strip()
    if not token:
        raise HTTPException(status_code=400, detail="Missing Firebase id_token")

    try:
        claims = await verify_firebase_id_token(token)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=401, detail=f"Invalid Firebase token: {exc}") from exc

    session = auth_store.upsert_google_user(
        email=claims["email"],
        name=claims["name"],
        google_sub=claims["uid"],
        avatar_url=claims.get("picture"),
        provider=claims["provider"],
    )
    auth_hub.publish(
        session["user"]["id"],
        "session_verified",
        {
            "selected_grade": session["selected_grade"],
            "progress": session["progress"],
        },
    )
    return session


@app.get("/api/auth/me")
def get_me_endpoint(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    _, session = _require_session(authorization)
    return session


@app.patch("/api/auth/profile")
def update_profile_endpoint(
    req: ProfileUpdateRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    _, session = _require_session(authorization)
    try:
        updated_user = auth_store.update_grade(
            session["user"]["id"], req.selected_grade
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    auth_hub.publish(
        updated_user["id"],
        "grade_updated",
        {"selected_grade": updated_user["selected_grade"]},
    )
    return {
        "user": updated_user,
        "selected_grade": updated_user["selected_grade"],
    }


@app.patch("/api/auth/progress")
def update_progress_endpoint(
    req: ProgressUpdateRequest,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    _, session = _require_session(authorization)
    try:
        progress = auth_store.upsert_progress(
            user_id=session["user"]["id"],
            module_id=req.module_id,
            node_id=req.node_id,
            status=req.status,
            evidence_quote=req.evidence_quote,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    auth_hub.publish(
        session["user"]["id"],
        "progress_updated",
        {
            "module_id": req.module_id,
            "node_id": req.node_id,
            "status": req.status,
            "progress": progress,
        },
    )
    return {"progress": progress}


@app.post("/api/auth/logout")
def logout_endpoint(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    token = _extract_bearer_token(authorization)
    user_id = auth_store.revoke_session(token)
    if user_id:
        auth_hub.publish(user_id, "signed_out", {"reason": "user_logout"})
    return {"signed_out": True}


@app.get("/api/auth/stream")
async def auth_stream_endpoint(
    request: Request,
    token: str = Query(...),
) -> StreamingResponse:
    session = auth_store.verify_session(token)
    if session is None:
        raise HTTPException(status_code=401, detail="Invalid or expired stream token")

    user_id = session["user"]["id"]
    queue = auth_hub.subscribe(user_id)

    async def event_generator():
        try:
            initial = json.dumps(
                {
                    "event": "connected",
                    "selected_grade": session["selected_grade"],
                    "progress": session["progress"],
                }
            )
            yield f"retry: 15000\nevent: connected\ndata: {initial}\n\n"
            if os.getenv("VERCEL"):
                return
            while True:
                if await request.is_disconnected():
                    break
                try:
                    item = await asyncio.wait_for(queue.get(), timeout=15.0)
                    yield f"event: {item['event']}\ndata: {json.dumps(item)}\n\n"
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            auth_hub.unsubscribe(user_id, queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get("/api/presets")
def list_presets() -> dict[str, list[dict[str, Any]]]:
    presets: list[dict[str, Any]] = []
    for name in (
        "projectile_motion.json",
        "rc_em_field.json",
        "enzyme_kinetics.json",
    ):
        path = FIXTURES_DIR / name
        if path.exists():
            spec = UnifiedModuleSpec.model_validate(
                json.loads(path.read_text(encoding="utf-8"))
            )
            presets.append(spec.model_dump())
    return {"presets": presets}


@app.post("/api/modules/verify")
def verify_module_endpoint(spec: UnifiedModuleSpec) -> dict[str, Any]:
    report = verify_module_math(spec)
    return report.model_dump()


@app.post("/api/modules/ingest")
async def ingest_module_endpoint(
    topic_prompt: str = Form(default=""),
    grade: int | None = Form(default=None),
    file: UploadFile | None = File(default=None),
) -> dict[str, Any]:
    image_b64: str | None = None
    if file is not None:
        raw_bytes = await file.read()
        if raw_bytes:
            mime = file.content_type or "image/png"
            encoded = base64.b64encode(raw_bytes).decode("ascii")
            image_b64 = f"data:{mime};base64,{encoded}"
    prompt = topic_prompt.strip() or (
        file.filename if file and file.filename else "Simple Harmonic Oscillator"
    )
    return await run_ingest_pipeline(prompt, image_b64, grade=grade)


@app.post("/api/modules/ingest-json")
async def ingest_module_json_endpoint(req: IngestJsonRequest) -> dict[str, Any]:
    return await run_ingest_pipeline(req.topic_prompt, req.image_base64, grade=req.grade)


@app.post("/api/modules/repair")
async def repair_module_endpoint(req: RepairRequest) -> dict[str, Any]:
    return await repair_sandpack_code(
        req.module_spec, req.code, req.error, req.stack
    )


@app.post("/api/modules/remix-theme")
async def remix_theme_endpoint(req: RemixThemeRequest) -> dict[str, Any]:
    ai_palette = await call_llm_json(
        system_prompt=(
            "Return JSON with keys accent_primary, accent_secondary, emissive_glow, "
            "scene_bg_tint (6-digit hex colors suitable for dark #0B0F19 UI, scene_bg_tint very dark luminance), "
            "palette_rationale."
        ),
        user_text=f"Create a fresh scientific palette for '{req.title}' ({req.subject}).",
        temperature=0.7,
        timeout=15.0,
    )
    if ai_palette is not None:
        try:
            palette = ThemePalette.model_validate(ai_palette)
            return {"theme_palette": palette.model_dump(), "source": "ai"}
        except Exception:
            pass

    lower = f"{req.subject} {req.title}".lower()
    if any(k in lower for k in ("bio", "chem", "enzyme", "cell", "mol")):
        palette = ThemePalette(
            accent_primary="#14B8A6",
            accent_secondary="#A855F7",
            emissive_glow="#2DD4BF",
            scene_bg_tint="#06181A",
            palette_rationale="Bio-teal and violet harmonic scheme for biochemical mechanisms.",
        )
    elif any(k in lower for k in ("elect", "circuit", "rc", "math", "signal")):
        palette = ThemePalette(
            accent_primary="#F59E0B",
            accent_secondary="#3B82F6",
            emissive_glow="#FBBF24",
            scene_bg_tint="#0A1022",
            palette_rationale="Solar amber and cobalt scheme for electrodynamics and circuits.",
        )
    else:
        palette = ThemePalette(
            accent_primary="#06B6D4",
            accent_secondary="#6366F1",
            emissive_glow="#22D3EE",
            scene_bg_tint="#071324",
            palette_rationale="Electric cyan and indigo palette for classical physics & aerospace.",
        )
    return {"theme_palette": palette.model_dump(), "source": "curated_discipline"}


@app.post("/api/socrates/turn")
async def socrates_turn_endpoint(req: SocratesTurnRequest) -> dict[str, Any]:
    openai_key = os.getenv("OPENAI_API_KEY")
    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not openai_key and not gemini_key:
        # Clean 503/fallback indicator so frontend deterministic Socratic engine runs smoothly
        raise HTTPException(
            status_code=503,
            detail="No LLM API key configured; frontend local Socratic engine active.",
        )

    if not openai_key and gemini_key:
        structured = await call_llm_json(
            system_prompt=(
                f"{req.system_prompt}\n\n"
                "Return JSON strictly with keys: reply_text (string, 1-3 crisp sentences ending in ONE probing question) "
                "and tool_calls (array of objects matching {tool_name, args} from the 4 allowed tools)."
            ),
            user_text=f"Student said: {req.student_text}",
            temperature=0.3,
            timeout=20.0,
        )
        if structured is None:
            raise HTTPException(status_code=502, detail="Upstream Gemini error")
        validated_calls = TOOL_LIST_ADAPTER.validate_python(
            structured.get("tool_calls") or []
        )
        return {
            "reply_text": structured.get("reply_text")
            or "Look at the updated 3D diagram — what changed and why?",
            "tool_calls": [c.model_dump() for c in validated_calls],
        }

    tools = [
        {
            "type": "function",
            "function": {
                "name": "update_node_mastery",
                "description": "Update student mastery color for a prerequisite concept node",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "node_id": {"type": "string"},
                        "status": {
                            "type": "string",
                            "enum": ["untested", "red", "amber", "green"],
                        },
                        "evidence_quote": {"type": "string"},
                        "missing_concept": {"type": ["string", "null"]},
                    },
                    "required": [
                        "node_id",
                        "status",
                        "evidence_quote",
                        "missing_concept",
                    ],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "set_lab_parameters",
                "description": "Adjust live 3D simulation slider parameters to expose contradictions or demonstrate physics",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "params": {
                            "type": "object",
                            "additionalProperties": {"type": "number"},
                        },
                        "highlight_variable": {"type": ["string", "null"]},
                        "reason": {"type": "string"},
                    },
                    "required": ["params", "highlight_variable", "reason"],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "focus_3d_element",
                "description": "Highlight a 3D diagram component and move camera preset",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "part_id": {"type": ["string", "null"]},
                        "camera_preset": {"type": ["string", "null"]},
                        "annotation_text": {"type": ["string", "null"]},
                        "explode_factor": {"type": ["number", "null"]},
                    },
                    "required": [
                        "part_id",
                        "camera_preset",
                        "annotation_text",
                        "explode_factor",
                    ],
                },
            },
        },
        {
            "type": "function",
            "function": {
                "name": "unlock_next_mission",
                "description": "Unlock the next prediction mission after mastery verification",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "mission_id": {"type": "string"},
                        "summary_feedback": {"type": "string"},
                    },
                    "required": ["mission_id", "summary_feedback"],
                },
            },
        },
    ]

    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(
            "https://api.openai.com/v1/chat/completions",
            headers={"Authorization": f"Bearer {openai_key}"},
            json={
                "model": os.getenv("OPENAI_TEXT_MODEL", "gpt-4o-mini"),
                "temperature": 0.3,
                "messages": [
                    {"role": "system", "content": req.system_prompt},
                    {"role": "user", "content": req.student_text},
                ],
                "tools": tools,
            },
        )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail="Upstream LLM error")

        message = resp.json()["choices"][0]["message"]
        raw_calls: list[dict[str, Any]] = []
        for tc in message.get("tool_calls") or []:
            fn = tc.get("function") or {}
            raw_calls.append(
                {
                    "tool_name": fn.get("name"),
                    "args": json.loads(fn.get("arguments") or "{}"),
                }
            )
        validated_calls = TOOL_LIST_ADAPTER.validate_python(raw_calls)
        return {
            "reply_text": message.get("content")
            or "Look at the updated 3D diagram — what changed and why?",
            "tool_calls": [c.model_dump() for c in validated_calls],
        }


@app.post("/api/voice/session")
async def create_voice_session(req: VoiceSessionRequest) -> dict[str, Any]:
    openai_key = os.getenv("OPENAI_API_KEY")
    if not openai_key:
        return {"mode": "browser_speech"}

    model = os.getenv("OPENAI_REALTIME_MODEL", "gpt-4o-realtime-preview")
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/realtime/sessions",
                headers={
                    "Authorization": f"Bearer {openai_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": model,
                    "voice": "verse",
                    "instructions": req.instructions,
                },
            )
            if resp.status_code == 200:
                payload = resp.json()
                secret = (payload.get("client_secret") or {}).get("value")
                if secret:
                    return {
                        "mode": "openai_realtime",
                        "client_secret": secret,
                        "model": model,
                    }
    except Exception:
        pass
    return {"mode": "browser_speech"}


@app.post("/api/voice/transcribe")
async def transcribe_voice_audio(
    file: UploadFile = File(...),
) -> dict[str, Any]:
    """Transcribes uploaded mic audio via OpenAI Whisper or Gemini when API keys are set."""
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty audio payload")

    openai_key = os.getenv("OPENAI_API_KEY")
    if openai_key:
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    data={"model": "whisper-1"},
                    files={
                        "file": (
                            file.filename or "speech.webm",
                            raw_bytes,
                            file.content_type or "audio/webm",
                        )
                    },
                )
                if resp.status_code == 200:
                    text = (resp.json().get("text") or "").strip()
                    if text:
                        return {"transcript": text, "source": "openai_whisper"}
        except Exception:
            pass

    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if gemini_key:
        try:
            model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
            b64_audio = base64.b64encode(raw_bytes).decode("ascii")
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}",
                    json={
                        "contents": [
                            {
                                "parts": [
                                    {"text": "Transcribe the spoken student audio verbatim. Return only plain text."},
                                    {
                                        "inline_data": {
                                            "mime_type": file.content_type or "audio/webm",
                                            "data": b64_audio,
                                        }
                                    },
                                ]
                            }
                        ]
                    },
                )
                if resp.status_code == 200:
                    text = (
                        resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    ).strip()
                    if text:
                        return {"transcript": text, "source": "gemini_audio"}
        except Exception:
            pass

    return {"transcript": "", "source": "browser_fallback"}


@app.post("/api/voice/speak")
async def synthesize_voice_speech(req: VoiceSpeakRequest) -> Response:
    """Synthesizes natural studio speech via OpenAI tts-1 when configured."""
    openai_key = os.getenv("OPENAI_API_KEY")
    cleaned = req.text.strip()
    if not openai_key or not cleaned:
        return Response(
            content=json.dumps({"mode": "browser_tts"}),
            media_type="application/json",
            status_code=200,
        )

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.openai.com/v1/audio/speech",
                headers={
                    "Authorization": f"Bearer {openai_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": "tts-1",
                    "voice": req.voice or "nova",
                    "input": cleaned[:800],
                    "format": "mp3",
                },
            )
            if resp.status_code == 200 and resp.content:
                return Response(content=resp.content, media_type="audio/mpeg")
    except Exception:
        pass

    return Response(
        content=json.dumps({"mode": "browser_tts"}),
        media_type="application/json",
        status_code=200,
    )
