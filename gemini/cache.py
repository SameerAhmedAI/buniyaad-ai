"""Simple on-disk JSON cache for Gemini responses.

Results generated while online (e.g. teacher activities per skill) are stored here and can be
exported to the app so they work offline.
"""

import hashlib
import json
import threading
from pathlib import Path

CACHE_PATH = Path(__file__).resolve().parent / ".cache" / "responses.json"
_lock = threading.Lock()


def _key(parts) -> str:
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def _load() -> dict:
    if CACHE_PATH.exists():
        with open(CACHE_PATH, encoding="utf-8") as f:
            return json.load(f)
    return {}


def cache_get(parts):
    with _lock:
        return _load().get(_key(parts))


def cache_set(parts, value):
    with _lock:
        data = _load()
        data[_key(parts)] = value
        CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
        with open(CACHE_PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
