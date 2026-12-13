from __future__ import annotations

import os
from typing import Any

from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
import httpx

_GOOGLE_REQUEST = google_requests.Request()


def _env_first(*keys: str) -> str:
    for key in keys:
        val = (os.getenv(key) or "").strip()
        if val:
            return val
    return ""


def get_firebase_web_config() -> dict[str, Any]:
    api_key = _env_first("FIREBASE_API_KEY", "NEXT_PUBLIC_FIREBASE_API_KEY")
    auth_domain = _env_first(
        "FIREBASE_AUTH_DOMAIN", "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"
    )
    project_id = _env_first("FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_PROJECT_ID")
    storage_bucket = _env_first(
        "FIREBASE_STORAGE_BUCKET", "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET"
    )
    messaging_sender_id = _env_first(
        "FIREBASE_MESSAGING_SENDER_ID", "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID"
    )
    app_id = _env_first("FIREBASE_APP_ID", "NEXT_PUBLIC_FIREBASE_APP_ID")

    enabled = bool(api_key and auth_domain and project_id and app_id)
    return {
        "enabled": enabled,
        "config": {
            "apiKey": api_key,
            "authDomain": auth_domain,
            "projectId": project_id,
            "storageBucket": storage_bucket,
            "messagingSenderId": messaging_sender_id,
            "appId": app_id,
        }
        if enabled
        else None,
    }


async def verify_firebase_id_token(token: str) -> dict[str, Any]:
    """
    Cryptographically verifies a Firebase Auth ID token using Google's x509 public
    certificates (and Identity Toolkit accounts:lookup fallback if only apiKey is set).
    Never decodes unverified JWT payloads.
    """
    fb_cfg = get_firebase_web_config()
    config = fb_cfg["config"] or {}
    project_id = (config.get("projectId") or _env_first("FIREBASE_PROJECT_ID", "NEXT_PUBLIC_FIREBASE_PROJECT_ID"))
    api_key = (config.get("apiKey") or _env_first("FIREBASE_API_KEY", "NEXT_PUBLIC_FIREBASE_API_KEY"))

    if not project_id and not api_key:
        raise RuntimeError(
            "Firebase server config missing (set FIREBASE_PROJECT_ID / FIREBASE_API_KEY)."
        )

    if project_id:
        claims = google_id_token.verify_firebase_token(
            token, _GOOGLE_REQUEST, audience=project_id
        )
        if not claims:
            raise ValueError("Invalid Firebase ID token claims")
        email = claims.get("email")
        if not email:
            raise ValueError("Firebase account does not expose an email address")
        firebase_info = claims.get("firebase") or {}
        sign_in_provider = firebase_info.get("sign_in_provider") or ""
        return {
            "uid": str(claims.get("sub") or claims.get("user_id") or ""),
            "email": str(email),
            "name": str(claims.get("name") or str(email).split("@")[0]),
            "picture": claims.get("picture"),
            "provider": "google" if sign_in_provider == "google.com" else "firebase",
        }

    # Live Identity Toolkit lookup when only Web API Key is present
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={api_key}",
            json={"idToken": token},
        )
        if resp.status_code != 200:
            raise ValueError("Firebase Identity Toolkit rejected idToken")
        users = resp.json().get("users") or []
        if not users:
            raise ValueError("No Firebase user found for idToken")
        u = users[0]
        email = u.get("email")
        if not email:
            raise ValueError("Firebase account missing email")
        provider_ids = [
            p.get("providerId") for p in (u.get("providerUserInfo") or [])
        ]
        return {
            "uid": str(u.get("localId") or ""),
            "email": str(email),
            "name": str(u.get("displayName") or str(email).split("@")[0]),
            "picture": u.get("photoUrl"),
            "provider": "google" if "google.com" in provider_ids else "firebase",
        }
