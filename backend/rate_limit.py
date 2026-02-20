"""
Shared rate-limiter instance.

Both main.py (SlowAPIMiddleware) and dashboard.py (@limiter.limit decorators)
must reference the same Limiter object. Keeping it here breaks the circular import.
"""
import os

from slowapi import Limiter
from slowapi.util import get_remote_address

API_RATE_LIMIT = os.getenv("API_RATE_LIMIT", "60/minute")

limiter = Limiter(key_func=get_remote_address, default_limits=[API_RATE_LIMIT])
