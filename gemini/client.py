"""Thin wrapper around the Gemini API (google-genai SDK).

Reads GEMINI_API_KEY and GEMINI_MODEL from the environment or a .env file at the repo root.
Every text call goes through the on-disk cache, so results generated while online stay
available offline and repeated demo calls don't spend quota.
"""

import json
import os
from pathlib import Path

from dotenv import load_dotenv

from gemini.cache import cache_get, cache_set

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DEFAULT_MODEL = "gemini-2.5-flash"  # override with GEMINI_MODEL in .env (check AI Studio for the latest Flash)

_client = None


class GeminiNotConfigured(RuntimeError):
    pass


def model_name() -> str:
    return os.getenv("GEMINI_MODEL", DEFAULT_MODEL)


PLACEHOLDER_KEYS = {"", "your-key-here", "your_api_key", "changeme"}


def _api_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def is_configured() -> bool:
    return _api_key() not in PLACEHOLDER_KEYS or fake_mode()


def fake_mode() -> bool:
    """GEMINI_FAKE=1 returns canned responses. For automated tests ONLY, never for a demo."""
    return os.getenv("GEMINI_FAKE") == "1"


def get_client():
    global _client
    if not is_configured():
        raise GeminiNotConfigured("GEMINI_API_KEY is not set. Copy .env.example to .env and add your key.")
    if _client is None:
        from google import genai
        _client = genai.Client(api_key=_api_key())
    return _client


def _parse_json(text: str):
    text = text.strip()
    if text.startswith("```"):
        text = text.strip("`")
        text = text[text.find("\n") + 1:] if "\n" in text else text
        text = text.rsplit("```", 1)[0]
    return json.loads(text)


def generate_json(prompt: str, temperature: float = 0.4, use_cache: bool = True):
    """Send a text prompt and return parsed JSON. Cached by (model, prompt, temperature)."""
    if fake_mode():
        from gemini.fake import fake_response
        return fake_response(prompt)
    key_parts = (model_name(), prompt, temperature)
    if use_cache:
        hit = cache_get(key_parts)
        if hit is not None:
            return hit
    from google.genai import types

    resp = get_client().models.generate_content(
        model=model_name(),
        contents=prompt,
        config=types.GenerateContentConfig(
            temperature=temperature,
            response_mime_type="application/json",
        ),
    )
    data = _parse_json(resp.text)
    if use_cache:
        cache_set(key_parts, data)
    return data


def generate_json_with_audio(prompt: str, audio_bytes: bytes, mime_type: str, temperature: float = 0.1):
    """Send a prompt plus inline audio (e.g. a child reading aloud) and return parsed JSON. Not cached."""
    if fake_mode():
        from gemini.fake import fake_response
        return fake_response(prompt, audio_bytes=len(audio_bytes))
    from google.genai import types

    resp = get_client().models.generate_content(
        model=model_name(),
        contents=[prompt, types.Part.from_bytes(data=audio_bytes, mime_type=mime_type)],
        config=types.GenerateContentConfig(
            temperature=temperature,
            response_mime_type="application/json",
        ),
    )
    return _parse_json(resp.text)
