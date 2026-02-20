import asyncio
import functools
import json
import logging
import time
from typing import Any, Callable, Dict, Optional, Tuple

from starlette.requests import Request as _StarletteRequest

logger = logging.getLogger(__name__)

_cache: Dict[str, Tuple[float, Any]] = {}
_lock = asyncio.Lock()
_MAX_ENTRIES = 200

# Singleflight: tracks in-flight async computations to prevent duplicate work
_inflight: Dict[str, asyncio.Future] = {}
_inflight_lock = asyncio.Lock()


def _normalize_value(v: Any) -> str:
    """Normalize values for consistent cache keys."""
    s = str(v)
    # Normalize date strings: "2024-01-01 00:00:00" -> "2024-01-01"
    if len(s) >= 10 and s[4:5] == '-' and s[7:8] == '-':
        try:
            return s[:10]
        except (ValueError, IndexError):
            pass
    # Normalize None-like values
    if s.lower() in ('none', 'null', ''):
        return 'none'
    return s


def _make_cache_key(func: Callable, args: Tuple[Any, ...], kwargs: Dict[str, Any]) -> str:
    # Exclude Starlette Request objects — they are injected by FastAPI for rate-limiting
    # purposes and must not form part of the business-logic cache key.
    key_payload = {
        "args": [_normalize_value(a) for a in args if not isinstance(a, _StarletteRequest)],
        "kwargs": {k: _normalize_value(v) for k, v in kwargs.items() if not isinstance(v, _StarletteRequest)},
    }
    return f"{func.__module__}.{func.__name__}:{json.dumps(key_payload, sort_keys=True, default=str)}"


def _evict_expired(ttl_seconds: int) -> None:
    """Evict expired entries, then apply LRU eviction if still over limit."""
    now = time.time()
    expired = [k for k, (ts, _) in _cache.items() if (now - ts) >= ttl_seconds]
    for k in expired:
        _cache.pop(k, None)

    if len(_cache) >= _MAX_ENTRIES:
        sorted_entries = sorted(_cache.items(), key=lambda x: x[1][0])
        to_remove = len(_cache) - _MAX_ENTRIES + 10
        for k, _ in sorted_entries[:to_remove]:
            _cache.pop(k, None)


def set_cache_hit():
    """Mark the current request as a cache hit (for observability headers)."""
    try:
        from athena_stats import set_cache_status
        set_cache_status("HIT")
    except ImportError:
        pass


def ttl_cache(ttl_seconds: int = 600) -> Callable:
    def decorator(func: Callable) -> Callable:
        if asyncio.iscoroutinefunction(func):

            @functools.wraps(func)
            async def async_wrapper(*args: Any, **kwargs: Any) -> Any:
                key = _make_cache_key(func, args, kwargs)
                now = time.time()

                # Fast path: check cache (no lock needed for reads)
                cached = _cache.get(key)
                if cached and (now - cached[0]) < ttl_seconds:
                    set_cache_hit()
                    return cached[1]

                # Singleflight: if another coroutine is computing this key, wait for it
                async with _inflight_lock:
                    # Re-check cache under lock (another task may have just finished)
                    cached = _cache.get(key)
                    if cached and (time.time() - cached[0]) < ttl_seconds:
                        set_cache_hit()
                        return cached[1]

                    existing_future = _inflight.get(key)
                    if existing_future is not None:
                        # Follower: another coroutine is already computing this
                        logger.debug(f"Singleflight follower for: {func.__name__}")
                    else:
                        # Leader: create a future for followers to await
                        loop = asyncio.get_running_loop()
                        future = loop.create_future()
                        _inflight[key] = future
                        existing_future = None

                if existing_future is not None:
                    # Follower path: wait for the leader's result
                    return await existing_future

                # Leader path: compute the result
                try:
                    result = await func(*args, **kwargs)
                    async with _lock:
                        if len(_cache) >= _MAX_ENTRIES:
                            _evict_expired(ttl_seconds)
                        _cache[key] = (time.time(), result)
                    # Resolve the future so all followers get the result
                    fut = _inflight.get(key)
                    if fut and not fut.done():
                        fut.set_result(result)
                    return result
                except Exception as e:
                    # On error, propagate to all followers
                    fut = _inflight.get(key)
                    if fut and not fut.done():
                        fut.set_exception(e)
                    raise
                finally:
                    async with _inflight_lock:
                        _inflight.pop(key, None)

            return async_wrapper

        @functools.wraps(func)
        def sync_wrapper(*args: Any, **kwargs: Any) -> Any:
            key = _make_cache_key(func, args, kwargs)
            now = time.time()
            cached = _cache.get(key)
            if cached and (now - cached[0]) < ttl_seconds:
                set_cache_hit()
                return cached[1]

            result = func(*args, **kwargs)
            if len(_cache) >= _MAX_ENTRIES:
                _evict_expired(ttl_seconds)
            _cache[key] = (now, result)
            return result

        return sync_wrapper

    return decorator
