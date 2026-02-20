from contextvars import ContextVar
from typing import Dict

athena_stats = ContextVar("athena_stats", default=None)

# Cumulative stats since server start (survives across requests)
_cumulative: Dict[str, object] = {"bytes_scanned": 0, "engine_ms": 0, "queries": 0}

def init_athena_stats() -> Dict[str, object]:
    return {"bytes_scanned": 0, "engine_ms": 0, "queries": 0, "cache_status": "MISS"}

def add_athena_stats(bytes_scanned: int = 0, engine_ms: int = 0, queries: int = 1) -> None:
    stats = athena_stats.get()
    if stats is None:
        return
    try:
        b = int(bytes_scanned or 0)
        stats["bytes_scanned"] += b
        _cumulative["bytes_scanned"] += b
    except (TypeError, ValueError):
        pass
    try:
        e = int(engine_ms or 0)
        stats["engine_ms"] += e
        _cumulative["engine_ms"] += e
    except (TypeError, ValueError):
        pass
    try:
        q = int(queries or 0)
        stats["queries"] += q
        _cumulative["queries"] += q
    except (TypeError, ValueError):
        pass

def get_cumulative_stats() -> Dict[str, object]:
    return dict(_cumulative)

def set_cache_status(status: str) -> None:
    """Set cache status for the current request (HIT or MISS)."""
    stats = athena_stats.get()
    if stats is not None:
        stats["cache_status"] = status
