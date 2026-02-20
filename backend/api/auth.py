"""
API key authentication dependency.

Usage: add `dependencies=[Depends(require_api_key)]` to the APIRouter.
Set DASHBOARD_API_KEY in the environment to enable enforcement.
If the variable is absent the check is skipped (useful for local dev without credentials).
"""
import os
import logging

from fastapi import HTTPException, Security, status
from fastapi.security import APIKeyHeader

logger = logging.getLogger(__name__)

_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def require_api_key(api_key: str = Security(_api_key_header)) -> None:
    expected = os.getenv("DASHBOARD_API_KEY", "")
    if not expected:
        # Key not configured — allow through. Log once at startup (see main.py).
        return
    if api_key != expected:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "forbidden", "message": "Invalid or missing API key"},
        )
