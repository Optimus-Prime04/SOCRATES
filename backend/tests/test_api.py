from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_health_and_presets() -> None:
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    presets = client.get("/api/presets")
    assert presets.status_code == 200
    items = presets.json()["presets"]
    assert len(items) == 3
    ids = {p["module_id"] for p in items}
    assert ids == {"projectile_motion_3d", "rc_em_field_3d", "enzyme_kinetics_3d"}


def test_ingest_json_and_repair_endpoints() -> None:
    ingest = client.post(
        "/api/modules/ingest-json",
        json={"topic_prompt": "Simple harmonic spring oscillator"},
    )
    assert ingest.status_code == 200
    payload = ingest.json()
    assert payload["verification_report"]["passed"] is True
    spec = payload["module_spec"]
    assert spec["module_id"] == "custom_harmonic_3d"

    repair = client.post(
        "/api/modules/repair",
        json={
            "module_spec": spec,
            "code": "export default function App(){ throw new Error('boom'); }",
            "error": "Error: boom",
            "stack": "at App.tsx:1",
        },
    )
    assert repair.status_code == 200
    repaired = repair.json()["repaired_code"]
    assert "LAB_SET_PARAMS" in repaired
    assert "LAB_READY" in repaired


def test_remix_theme_endpoint() -> None:
    resp = client.post(
        "/api/modules/remix-theme",
        json={"subject": "Biology / Enzymes", "title": "Enzyme Kinetics"},
    )
    assert resp.status_code == 200
    palette = resp.json()["theme_palette"]
    assert palette["accent_primary"].startswith("#")
    assert palette["scene_bg_tint"].startswith("#")


def test_multipart_textbook_upload_ingest() -> None:
    fake_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    resp = client.post(
        "/api/modules/ingest",
        data={"topic_prompt": "Parallel plate capacitor RC circuit"},
        files={"file": ("diagram.png", fake_png, "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["verification_report"]["passed"] is True
    assert data["module_spec"]["source_image_url"].startswith("data:image/png;base64,")


def test_google_auth_rejects_empty_token() -> None:
    resp = client.post("/api/auth/google", json={"id_token": ""})
    assert resp.status_code == 400


def test_realtime_credentials_auth_lifecycle(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("SOCRATES_DB_PATH", str(tmp_path / "test_auth.db"))
    from auth.store import AuthStore
    import main as main_module

    test_store = AuthStore(tmp_path / "test_auth.db")
    monkeypatch.setattr(main_module, "auth_store", test_store)

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["realtime_stream"] is True

    # Unknown identifier check
    chk1 = client.post("/api/auth/check-identifier", json={"identifier": "riya.patel@gmail.com"})
    assert chk1.status_code == 200
    assert chk1.json()["exists"] is False

    # Register real account
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Riya Patel",
            "identifier": "riya.patel@gmail.com",
            "password": "socrates-secure-pass",
            "grade": 11,
        },
    )
    assert reg.status_code == 200
    reg_data = reg.json()
    token = reg_data["access_token"]
    assert reg_data["user"]["email"] == "riya.patel@gmail.com"
    assert reg_data["selected_grade"] == 11

    # Identifier now exists
    chk2 = client.post("/api/auth/check-identifier", json={"identifier": "riya.patel@gmail.com"})
    assert chk2.json()["exists"] is True

    # Wrong password rejected with 401
    bad_login = client.post(
        "/api/auth/login",
        json={"identifier": "riya.patel@gmail.com", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # Valid login issues fresh session
    good_login = client.post(
        "/api/auth/login",
        json={"identifier": "riya.patel@gmail.com", "password": "socrates-secure-pass"},
    )
    assert good_login.status_code == 200
    token = good_login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Verify session & update grade + mastery progress
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["name"] == "Riya Patel"

    prof = client.patch("/api/auth/profile", json={"selected_grade": 12}, headers=headers)
    assert prof.status_code == 200
    assert prof.json()["selected_grade"] == 12

    prog = client.patch(
        "/api/auth/progress",
        json={
            "module_id": "projectile_motion_3d",
            "node_id": "range_symmetry",
            "status": "green",
            "evidence_quote": "vx shrinks while T grows",
        },
        headers=headers,
    )
    assert prog.status_code == 200
    assert prog.json()["progress"]["projectile_motion_3d"]["range_symmetry"] == "green"

    # Logout revokes session
    out = client.post("/api/auth/logout", headers=headers)
    assert out.status_code == 200
    assert out.json()["signed_out"] is True
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_firebase_auth_endpoint(tmp_path, monkeypatch) -> None:
    from auth.store import AuthStore
    import main as main_module

    test_store = AuthStore(tmp_path / "test_fb_auth.db")
    monkeypatch.setattr(main_module, "auth_store", test_store)

    # Empty token rejected
    empty_resp = client.post("/api/auth/firebase", json={"id_token": ""})
    assert empty_resp.status_code == 400

    # Mock cryptographic Firebase verifier for valid Google Firebase session
    async def fake_verify(token: str) -> dict:
        if token != "valid-firebase-jwt":
            raise ValueError("Signature invalid")
        return {
            "uid": "firebase-uid-999",
            "email": "kabir.sharma@gmail.com",
            "name": "Kabir Sharma",
            "picture": "https://example.com/kabir.jpg",
            "provider": "google",
        }

    monkeypatch.setattr(main_module, "verify_firebase_id_token", fake_verify)

    bad_resp = client.post("/api/auth/firebase", json={"id_token": "tampered-jwt"})
    assert bad_resp.status_code == 401

    good_resp = client.post("/api/auth/firebase", json={"id_token": "valid-firebase-jwt"})
    assert good_resp.status_code == 200
    payload = good_resp.json()
    assert payload["user"]["email"] == "kabir.sharma@gmail.com"
    assert payload["user"]["provider"] == "google"
    assert payload["access_token"]

    me = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {payload['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["user"]["name"] == "Kabir Sharma"


def test_multidomain_photo_to_3d_and_voice_endpoints() -> None:
    from io import BytesIO
    from PIL import Image

    buf = BytesIO()
    Image.new("RGB", (64, 48), color=(20, 120, 210)).save(buf, format="PNG")
    png_bytes = buf.getvalue()

    for topic, expected_id in [
        ("Snell refraction in glass slab", "custom_refraction_3d"),
        ("Convex lens focal length magnification", "custom_ray_optics_lens_3d"),
        ("Ohms law Joule heating bulb", "custom_ohms_circuit_3d"),
        ("Alternating current series LCR resonance", "custom_lcr_resonance_3d"),
        ("Solenoid magnetic field lines", "custom_solenoid_3d"),
        ("Satellite orbital gravity", "custom_orbit_gravity_3d"),
        ("Bohr hydrogen atomic shells", "custom_bohr_atomic_3d"),
        ("Arrhenius activation energy barrier", "custom_kinetics_barrier_3d"),
    ]:
        res = client.post(
            "/api/modules/ingest",
            data={"topic_prompt": topic, "grade": "10"},
            files={"file": ("diagram.png", png_bytes, "image/png")},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["verification_report"]["passed"] is True
        assert body["module_spec"]["module_id"] == expected_id
        assert body["image_meta"]["width"] == 64
        assert body["image_meta"]["height"] == 48
        assert "Photo-to-3D analysis" in body["module_spec"]["source_excerpt"]

    # Blank IMG filename routes using image color analysis cleanly
    cool_res = client.post(
        "/api/modules/ingest",
        data={"topic_prompt": "", "grade": "10"},
        files={"file": ("IMG_2026.png", png_bytes, "image/png")},
    )
    assert cool_res.status_code == 200
    assert cool_res.json()["verification_report"]["passed"] is True

    # Voice endpoints degrade gracefully cleanly without external API keys
    tr = client.post(
        "/api/voice/transcribe",
        files={"file": ("speech.webm", b"fake-audio-bytes", "audio/webm")},
    )
    assert tr.status_code == 200
    assert tr.json()["source"] in {"browser_fallback", "openai_whisper", "gemini_audio"}

    sp = client.post("/api/voice/speak", json={"text": "Why does 60 degrees match 30 degrees?"})
    assert sp.status_code == 200


def test_vercel_services_config_and_api_health() -> None:
    import json
    from pathlib import Path

    root_dir = Path(__file__).resolve().parents[2]
    vercel_cfg = json.loads((root_dir / "vercel.json").read_text(encoding="utf-8"))

    services = vercel_cfg["services"]
    assert set(services.keys()) == {"web", "backend"}
    assert services["web"]["root"] == "web"
    assert services["web"]["framework"] == "nextjs"
    assert services["web"]["bindings"] == [
        {
            "type": "service",
            "service": "backend",
            "format": "url",
            "env": "BACKEND_URL",
        }
    ]
    assert services["backend"]["root"] == "backend"
    assert services["backend"]["framework"] == "fastapi"
    assert services["backend"]["entrypoint"] == "main:app"
    assert vercel_cfg["rewrites"] == [
        {"source": "/(.*)", "destination": {"service": "web"}}
    ]

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_sync_shared_assets_mirrors_contracts_and_fixtures(tmp_path) -> None:
    import sync_shared

    original_shared = sync_shared.SHARED_DIR
    try:
        sync_shared.SHARED_DIR = tmp_path / "_shared"
        sync_shared.sync_shared_assets()
        assert (sync_shared.SHARED_DIR / "contracts" / "module_spec.py").exists()
        assert (sync_shared.SHARED_DIR / "fixtures" / "projectile_motion.json").exists()
        assert not (sync_shared.SHARED_DIR / "contracts" / "moduleSpec.ts").exists()
    finally:
        sync_shared.SHARED_DIR = original_shared


def test_stateless_session_hydration_and_socrates_turn_fallback(tmp_path, monkeypatch) -> None:
    from auth.store import AuthStore
    import main as main_module

    monkeypatch.setenv("SOCRATES_AUTH_SECRET", "unit-test-shared-secret")
    store_a = AuthStore(tmp_path / "container_a.db")
    monkeypatch.setattr(main_module, "auth_store", store_a)

    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Container Hop",
            "identifier": "hop@socrates.edu",
            "password": "socrates-secure-pass",
            "grade": 10,
        },
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]

    # Switch to a clean SQLite DB simulating a different serverless container cold start
    store_b = AuthStore(tmp_path / "container_b.db")
    monkeypatch.setattr(main_module, "auth_store", store_b)

    headers = {"Authorization": f"Bearer {token}"}
    prog = client.patch(
        "/api/auth/progress",
        json={
            "module_id": "projectile_motion_3d",
            "node_id": "range_symmetry",
            "status": "green",
            "evidence_quote": "Verified after container switch",
        },
        headers=headers,
    )
    assert prog.status_code == 200
    assert prog.json()["progress"]["projectile_motion_3d"]["range_symmetry"] == "green"

    # Without LLM API keys configured, /api/socrates/turn returns clean 200 local_fallback
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    preset = client.get("/api/presets").json()["presets"][0]
    turn = client.post(
        "/api/socrates/turn",
        json={
            "student_text": "60 degrees goes farther",
            "system_prompt": "Test prompt",
            "module_spec": preset,
            "lab_params": {"v0": 22.0, "theta_deg": 45.0, "g": 9.8},
        },
    )
    assert turn.status_code == 200
    assert turn.json()["source"] == "local_fallback"


