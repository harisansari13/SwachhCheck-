"""
Thread-safe in-memory TTL cache for high-concurrency read-heavy endpoints.
"""
from __future__ import annotations

import threading
import time
from typing import Any, Dict, Optional, Tuple


class TTLCache:
    """Simple thread-safe key-value cache with per-entry expiration."""

    def __init__(self) -> None:
        self._store: Dict[str, Tuple[float, Any]] = {}
        self._lock = threading.RLock()

    def get(self, key: str) -> Optional[Any]:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if entry is None:
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any, ttl_seconds: float = 30.0) -> None:
        expires_at = time.monotonic() + ttl_seconds
        with self._lock:
            self._store[key] = (expires_at, value)

    def invalidate(self, prefix: str = "") -> None:
        """Invalidate all keys matching *prefix* (or clear all if empty)."""
        with self._lock:
            if not prefix:
                self._store.clear()
                return
            keys_to_remove = [k for k in self._store if k.startswith(prefix)]
            for k in keys_to_remove:
                self._store.pop(k, None)

    def clear(self) -> None:
        """Clear all entries from cache."""
        self.invalidate("")


app_cache = TTLCache()


def invalidate_complaint_caches() -> None:
    app_cache.invalidate("complaints:")


def invalidate_tax_caches() -> None:
    app_cache.invalidate("tax:")
