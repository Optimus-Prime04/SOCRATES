from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx


async def call_llm_json(
    system_prompt: str,
    user_text: str,
    image_base64: str | None = None,
    temperature: float = 0.2,
    timeout: float = 30.0,
) -> dict[str, Any] | None:
    """
    Calls OpenAI or Gemini (whichever key is configured in .env) and returns parsed JSON.
    Returns None gracefully if no key is configured or the upstream call fails.
    """
    openai_key = os.getenv("OPENAI_API_KEY")
    if openai_key:
        user_content: list[dict[str, Any]] = [{"type": "text", "text": user_text}]
        if image_base64:
            data_url = (
                image_base64
                if image_base64.startswith("data:")
                else f"data:image/png;base64,{image_base64}"
            )
            user_content.append({"type": "image_url", "image_url": {"url": data_url}})
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": os.getenv("OPENAI_INGEST_MODEL", "gpt-4o-mini"),
                        "response_format": {"type": "json_object"},
                        "temperature": temperature,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_content},
                        ],
                    },
                )
                if resp.status_code == 200:
                    content = resp.json()["choices"][0]["message"]["content"]
                    return json.loads(content)
        except Exception:
            pass

    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
        parts: list[dict[str, Any]] = [{"text": f"{system_prompt}\n\n{user_text}"}]
        if image_base64:
            mime = "image/png"
            b64_data = image_base64
            if image_base64.startswith("data:"):
                match = re.match(r"^data:([^;]+);base64,(.*)$", image_base64, re.DOTALL)
                if match:
                    mime, b64_data = match.group(1), match.group(2)
            parts.append({"inline_data": {"mime_type": mime, "data": b64_data}})
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                resp = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={gemini_key}",
                    json={
                        "contents": [{"parts": parts}],
                        "generationConfig": {
                            "temperature": temperature,
                            "responseMimeType": "application/json",
                        },
                    },
                )
                if resp.status_code == 200:
                    text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                    return json.loads(text)
        except Exception:
            pass

    return None
