from __future__ import annotations

import asyncio
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import sqlite3
import threading
from typing import Any
import uuid


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _utc_iso() -> str:
    return _utc_now().isoformat()


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def _hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    actual_salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        actual_salt.encode("utf-8"),
        120_000,
    ).hex()
    return actual_salt, digest


def _verify_password(password: str, salt: str, expected_digest: str) -> bool:
    _, candidate = _hash_password(password, salt)
    return hmac.compare_digest(candidate, expected_digest)


class AuthEventHub:
    """Async per-user fan-out hub powering live SSE auth & progress sync."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[dict[str, Any]]]] = {}
        self._lock = threading.Lock()

    def subscribe(self, user_id: str) -> asyncio.Queue[dict[str, Any]]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=64)
        with self._lock:
            self._subscribers.setdefault(user_id, set()).add(queue)
        return queue

    def unsubscribe(
        self, user_id: str, queue: asyncio.Queue[dict[str, Any]]
    ) -> None:
        with self._lock:
            queues = self._subscribers.get(user_id)
            if queues is not None:
                queues.discard(queue)
                if not queues:
                    self._subscribers.pop(user_id, None)

    def publish(self, user_id: str, event_type: str, payload: dict[str, Any]) -> None:
        event = {
            "event": event_type,
            "timestamp": _utc_iso(),
            "payload": payload,
        }
        with self._lock:
            queues = list(self._subscribers.get(user_id, set()))
        for q in queues:
            if q.full():
                try:
                    q.get_nowait()
                except asyncio.QueueEmpty:
                    pass
            try:
                q.put_nowait(event)
            except asyncio.QueueFull:
                pass


class AuthStore:
    """SQLite-backed user accounts, salted passwords, signed tokens, and progress."""

    def __init__(self, db_path: Path | None = None) -> None:
        is_serverless = bool(
            os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME")
        )
        default_path = (
            Path("/tmp/socrates_data/socrates_auth.db")
            if is_serverless
            else Path(__file__).resolve().parents[1] / "data" / "socrates_auth.db"
        )
        env_path = os.getenv("SOCRATES_DB_PATH")
        self.db_path = db_path or (Path(env_path) if env_path else default_path)
        try:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        except OSError:
            self.db_path = Path("/tmp/socrates_data/socrates_auth.db")
            self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._secret = self._load_or_create_secret()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _load_or_create_secret(self) -> bytes:
        env_secret = os.getenv("SOCRATES_AUTH_SECRET")
        if env_secret:
            return env_secret.encode("utf-8")
        if os.getenv("VERCEL"):
            fb_key = os.getenv("FIREBASE_API_KEY") or os.getenv("NEXT_PUBLIC_FIREBASE_API_KEY")
            if fb_key:
                return hashlib.sha256(f"{fb_key}:socrates-vercel".encode("utf-8")).digest()
        secret_file = self.db_path.parent / ".auth_secret"
        if secret_file.exists():
            return secret_file.read_text(encoding="utf-8").strip().encode("utf-8")
        generated = secrets.token_hex(32)
        secret_file.write_text(generated, encoding="utf-8")
        return generated.encode("utf-8")

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    email TEXT UNIQUE NOT NULL,
                    username TEXT UNIQUE,
                    name TEXT NOT NULL,
                    password_salt TEXT,
                    password_hash TEXT,
                    avatar_url TEXT,
                    provider TEXT NOT NULL,
                    selected_grade INTEGER,
                    created_at TEXT NOT NULL,
                    last_seen_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    revoked INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS module_progress (
                    user_id TEXT NOT NULL,
                    module_id TEXT NOT NULL,
                    node_id TEXT NOT NULL,
                    status TEXT NOT NULL,
                    evidence_quote TEXT,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (user_id, module_id, node_id)
                );
                """
            )

    def _sign_token(self, raw_id: str) -> str:
        sig = hmac.new(self._secret, raw_id.encode("utf-8"), hashlib.sha256).hexdigest()
        return f"{raw_id}.{sig}"

    def _verify_signature(self, signed_token: str) -> bool:
        if "." not in signed_token:
            return False
        raw_id, provided_sig = signed_token.rsplit(".", 1)
        expected = hmac.new(
            self._secret, raw_id.encode("utf-8"), hashlib.sha256
        ).hexdigest()
        return hmac.compare_digest(provided_sig, expected)

    def _sign_session_payload(self, user_row: sqlite3.Row, expires: datetime) -> str:
        claims = {
            "sid": secrets.token_urlsafe(12),
            "uid": user_row["id"],
            "email": user_row["email"],
            "username": user_row["username"],
            "name": user_row["name"],
            "avatar_url": user_row["avatar_url"],
            "provider": user_row["provider"],
            "grade": user_row["selected_grade"],
            "exp": int(expires.timestamp()),
        }
        encoded = (
            base64.urlsafe_b64encode(
                json.dumps(claims, separators=(",", ":")).encode("utf-8")
            )
            .rstrip(b"=")
            .decode("ascii")
        )
        return self._sign_token(f"v2.{encoded}")

    def _decode_v2_claims(self, signed_token: str) -> dict[str, Any] | None:
        if not self._verify_signature(signed_token):
            return None
        payload_part, _ = signed_token.rsplit(".", 1)
        if not payload_part.startswith("v2."):
            return None
        b64 = payload_part[3:]
        padded = b64 + "=" * ((4 - len(b64) % 4) % 4)
        try:
            claims = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        except Exception:
            return None
        if not isinstance(claims, dict) or not claims.get("uid"):
            return None
        if int(claims.get("exp", 0)) <= int(_utc_now().timestamp()):
            return None
        return claims

    @staticmethod
    def _serialize_user(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "username": row["username"],
            "avatar_url": row["avatar_url"],
            "provider": row["provider"],
            "selected_grade": row["selected_grade"],
            "last_seen_at": row["last_seen_at"],
        }

    def check_identifier(self, identifier: str) -> dict[str, Any]:
        norm = identifier.strip().lower()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT id, name, email, username, provider, selected_grade FROM users WHERE lower(email) = ? OR lower(username) = ?",
                (norm, norm),
            ).fetchone()
        if row is None:
            return {"exists": False, "provider": None, "display_name": None}
        return {
            "exists": True,
            "provider": row["provider"],
            "display_name": row["name"],
            "email": row["email"],
        }

    def _create_session(self, conn: sqlite3.Connection, user_id: str) -> str:
        expires = _utc_now() + timedelta(days=14)
        user_row = conn.execute(
            "SELECT * FROM users WHERE id = ?", (user_id,)
        ).fetchone()
        raw_token = (
            self._sign_session_payload(user_row, expires)
            if user_row is not None
            else self._sign_token(secrets.token_urlsafe(24))
        )
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)",
            (_hash_token(raw_token), user_id, expires.isoformat(), _utc_iso()),
        )
        return raw_token

    def get_user_progress(self, user_id: str) -> dict[str, dict[str, str]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT module_id, node_id, status FROM module_progress WHERE user_id = ?",
                (user_id,),
            ).fetchall()
        out: dict[str, dict[str, str]] = {}
        for r in rows:
            out.setdefault(r["module_id"], {})[r["node_id"]] = r["status"]
        return out

    def register_credentials(
        self,
        full_name: str,
        identifier: str,
        password: str,
        grade: int | None = None,
    ) -> dict[str, Any]:
        cleaned = identifier.strip().lower()
        if not cleaned or len(password) < 6:
            raise ValueError("Identifier required and password must be at least 6 characters.")

        email = cleaned if "@" in cleaned else f"{cleaned}@socrates.local"
        username = cleaned.split("@")[0] if "@" in cleaned else cleaned
        name = full_name.strip() or username.replace(".", " ").title()
        valid_grade = grade if grade in (10, 11, 12) else None

        salt, pwd_hash = _hash_password(password)
        now = _utc_iso()
        user_id = f"usr_{uuid.uuid4().hex[:16]}"

        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT id FROM users WHERE lower(email) = ? OR lower(username) = ?",
                (email, username),
            ).fetchone()
            if existing is not None:
                raise KeyError("An account with that email or username already exists.")

            conn.execute(
                """
                INSERT INTO users (
                    id, email, username, name, password_salt, password_hash,
                    avatar_url, provider, selected_grade, created_at, last_seen_at
                ) VALUES (?, ?, ?, ?, ?, ?, NULL, 'credentials', ?, ?, ?)
                """,
                (user_id, email, username, name, salt, pwd_hash, valid_grade, now, now),
            )
            token = self._create_session(conn, user_id)
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()

        user = self._serialize_user(row)
        return {
            "access_token": token,
            "user": user,
            "selected_grade": user["selected_grade"],
            "progress": {},
        }

    def login_credentials(self, identifier: str, password: str) -> dict[str, Any]:
        norm = identifier.strip().lower()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE lower(email) = ? OR lower(username) = ?",
                (norm, norm),
            ).fetchone()
            if row is None or not row["password_hash"] or not row["password_salt"]:
                raise PermissionError("Invalid email/username or password.")
            if not _verify_password(password, row["password_salt"], row["password_hash"]):
                raise PermissionError("Invalid email/username or password.")
            now = _utc_iso()
            conn.execute(
                "UPDATE users SET last_seen_at = ? WHERE id = ?",
                (now, row["id"]),
            )
            token = self._create_session(conn, row["id"])
            updated_row = conn.execute(
                "SELECT * FROM users WHERE id = ?", (row["id"],)
            ).fetchone()
            conn.commit()

        user = self._serialize_user(updated_row)
        return {
            "access_token": token,
            "user": user,
            "selected_grade": user["selected_grade"],
            "progress": self.get_user_progress(user["id"]),
        }

    def upsert_google_user(
        self,
        email: str,
        name: str,
        google_sub: str,
        avatar_url: str | None = None,
        provider: str = "google",
    ) -> dict[str, Any]:
        norm_email = email.strip().lower()
        username = norm_email.split("@")[0]
        now = _utc_iso()
        prefix = "goog" if provider == "google" else "fb"
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE lower(email) = ?", (norm_email,)
            ).fetchone()
            if row is None:
                user_id = (
                    f"{prefix}_{google_sub[:20]}"
                    if google_sub
                    else f"usr_{uuid.uuid4().hex[:16]}"
                )
                conn.execute(
                    """
                    INSERT INTO users (
                        id, email, username, name, password_salt, password_hash,
                        avatar_url, provider, selected_grade, created_at, last_seen_at
                    ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, NULL, ?, ?)
                    """,
                    (
                        user_id,
                        norm_email,
                        username,
                        name,
                        avatar_url,
                        provider,
                        now,
                        now,
                    ),
                )
            else:
                user_id = row["id"]
                conn.execute(
                    "UPDATE users SET name = ?, avatar_url = COALESCE(?, avatar_url), provider = ?, last_seen_at = ? WHERE id = ?",
                    (name, avatar_url, provider, now, user_id),
                )
            token = self._create_session(conn, user_id)
            fresh = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()

        user = self._serialize_user(fresh)
        return {
            "access_token": token,
            "user": user,
            "selected_grade": user["selected_grade"],
            "progress": self.get_user_progress(user["id"]),
        }

    def verify_session(self, raw_token: str) -> dict[str, Any] | None:
        if not raw_token or not self._verify_signature(raw_token):
            return None
        token_hash = _hash_token(raw_token)
        with self._lock, self._connect() as conn:
            sess = conn.execute(
                "SELECT user_id, expires_at, revoked FROM sessions WHERE token_hash = ?",
                (token_hash,),
            ).fetchone()
            if sess is not None:
                if int(sess["revoked"]) != 0:
                    return None
                if datetime.fromisoformat(sess["expires_at"]) <= _utc_now():
                    return None
                user_id = sess["user_id"]
            else:
                # Re-hydrate user + session cleanly across stateless serverless containers
                claims = self._decode_v2_claims(raw_token)
                if claims is None:
                    return None
                user_id = str(claims["uid"])
                now = _utc_iso()
                expires_iso = datetime.fromtimestamp(
                    int(claims["exp"]), tz=timezone.utc
                ).isoformat()
                valid_grade = (
                    claims.get("grade")
                    if claims.get("grade") in (10, 11, 12)
                    else None
                )
                conn.execute(
                    """
                    INSERT OR IGNORE INTO users (
                        id, email, username, name, password_salt, password_hash,
                        avatar_url, provider, selected_grade, created_at, last_seen_at
                    ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)
                    """,
                    (
                        user_id,
                        str(claims.get("email") or f"{user_id}@socrates.local"),
                        str(claims.get("username") or user_id),
                        str(claims.get("name") or "Student"),
                        claims.get("avatar_url"),
                        str(claims.get("provider") or "credentials"),
                        valid_grade,
                        now,
                        now,
                    ),
                )
                conn.execute(
                    "INSERT OR IGNORE INTO sessions (token_hash, user_id, expires_at, revoked, created_at) VALUES (?, ?, ?, 0, ?)",
                    (token_hash, user_id, expires_iso, now),
                )
            row = conn.execute(
                "SELECT * FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            if row is None:
                return None
            conn.execute(
                "UPDATE users SET last_seen_at = ? WHERE id = ?",
                (_utc_iso(), row["id"]),
            )
            conn.commit()
        user = self._serialize_user(row)
        return {
            "user": user,
            "selected_grade": user["selected_grade"],
            "progress": self.get_user_progress(user["id"]),
        }

    def update_grade(self, user_id: str, grade: int) -> dict[str, Any]:
        if grade not in (10, 11, 12):
            raise ValueError("Grade must be 10, 11, or 12.")
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE users SET selected_grade = ?, last_seen_at = ? WHERE id = ?",
                (grade, _utc_iso(), user_id),
            )
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            conn.commit()
        return self._serialize_user(row)

    def upsert_progress(
        self,
        user_id: str,
        module_id: str,
        node_id: str,
        status: str,
        evidence_quote: str | None = None,
    ) -> dict[str, dict[str, str]]:
        if status not in ("untested", "red", "amber", "green"):
            raise ValueError("Invalid node mastery status.")
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO module_progress (user_id, module_id, node_id, status, evidence_quote, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, module_id, node_id) DO UPDATE SET
                    status = excluded.status,
                    evidence_quote = excluded.evidence_quote,
                    updated_at = excluded.updated_at
                """,
                (user_id, module_id, node_id, status, evidence_quote, _utc_iso()),
            )
            conn.commit()
        return self.get_user_progress(user_id)

    def revoke_session(self, raw_token: str) -> str | None:
        if not raw_token:
            return None
        token_hash = _hash_token(raw_token)
        with self._lock, self._connect() as conn:
            sess = conn.execute(
                "SELECT user_id FROM sessions WHERE token_hash = ?", (token_hash,)
            ).fetchone()
            conn.execute(
                "UPDATE sessions SET revoked = 1 WHERE token_hash = ?",
                (token_hash,),
            )
            conn.commit()
        return sess["user_id"] if sess is not None else None
