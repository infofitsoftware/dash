import asyncio
import os
import uuid
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from dotenv import load_dotenv
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from athena_stats import athena_stats, init_athena_stats
from rate_limit import limiter

# Load environment variables from the project root .env
ROOT_ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ROOT_ENV_PATH)

# Configure logging
logging.basicConfig(
    level=getattr(logging, os.getenv("LOG_LEVEL", "INFO")),
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

# Import API routes (after env is loaded)
from api.routes import dashboard
from database_service import DatabaseService, DatabaseError

# Cache warming configuration
CACHE_WARMING_ENABLED = os.getenv("CACHE_WARMING_ENABLED", "true").lower() in ("1", "true", "yes")
WARM_INTERVAL_SECONDS = 540  # 9 minutes, slightly under TTL_AGGREGATE (600 s)

ATHENA_COST_PER_TB_USD = float(os.getenv("ATHENA_COST_PER_TB_USD", "5.0"))


async def _warm_dashboard_cache():
    """Background task that pre-warms cache for the most common filterless dashboard views."""
    await asyncio.sleep(5)  # let the app fully initialize first
    while True:
        # Initialize a fresh Athena stats context so warm-up costs are isolated
        # and don't bleed into subsequent real request contexts.
        token = athena_stats.set(init_athena_stats())
        try:
            logger.info("Cache warm-up: starting cycle")
            # Create a mock request for functions that require it (used only for rate limiting)
            # The request object is only needed for the rate limiter decorator
            from starlette.requests import Request
            from starlette.datastructures import Headers, MutableHeaders
            
            # Create a minimal ASGI scope for the mock request
            mock_scope = {
                "type": "http",
                "method": "GET",
                "path": "/api/overview",
                "headers": [],
                "query_string": b"",
                "client": ("127.0.0.1", 0),
                "server": ("localhost", 8000),
                "scheme": "http",
                "root_path": "",
            }
            mock_request = Request(mock_scope)
            
            # Run all warm-up tasks in parallel; individual failures are non-fatal
            results = await asyncio.gather(
                dashboard.get_overview(mock_request, top_tenants_limit=10),
                dashboard.get_filter_options(),
                asyncio.to_thread(dashboard.db_service.get_adoption_consolidated),
                asyncio.to_thread(dashboard.db_service.get_reports_consolidated, "weekly-usage"),
                return_exceptions=True,
            )
            failed = [r for r in results if isinstance(r, Exception)]
            if failed:
                logger.warning(f"Cache warm-up: {len(failed)}/4 tasks failed: {failed}")
            else:
                logger.info("Cache warm-up: cycle complete (4 endpoints warmed in parallel)")
        except Exception as e:
            logger.warning(f"Cache warm-up failed (non-fatal): {e}")
        finally:
            athena_stats.reset(token)
        await asyncio.sleep(WARM_INTERVAL_SECONDS)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Warn if auth key is not configured
    if not os.getenv("DASHBOARD_API_KEY"):
        logger.warning(
            "DASHBOARD_API_KEY is not set — all API endpoints are publicly accessible. "
            "Set this variable before exposing the service externally."
        )

    task = None
    if CACHE_WARMING_ENABLED:
        task = asyncio.create_task(_warm_dashboard_cache())
        logger.info("Background cache warming enabled")
    else:
        logger.info("Background cache warming disabled")

    yield

    if task:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


# ---------------------------------------------------------------------------
# Rate limiter (slowapi) — applied globally via SlowAPIMiddleware.
# The limiter instance lives in rate_limit.py so dashboard.py can import it
# without creating a circular dependency.
# Heavy Athena endpoints also carry an explicit per-route limit in dashboard.py.
# ---------------------------------------------------------------------------

app = FastAPI(title="Dashboard API", version="1.0.0", lifespan=lifespan)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(SlowAPIMiddleware)

# ---------------------------------------------------------------------------
# CORS — compliant configuration (no wildcard headers, no misleading credentials)
# ---------------------------------------------------------------------------
CORS_ORIGINS = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://localhost:5173,http://localhost:5174,"
    "http://127.0.0.1:5173,http://127.0.0.1:5174",
)
allowed_origins = [o.strip() for o in CORS_ORIGINS.split(",")]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,  # meaningless without real session/token auth
    allow_methods=["GET"],
    allow_headers=["Content-Type", "X-API-Key", "Authorization"],
    expose_headers=[
        "X-Athena-Bytes-Scanned",
        "X-Athena-Engine-Ms",
        "X-Athena-Queries",
        "X-Athena-Cost-Usd",
        "X-Cache-Status",
        "X-Request-ID",
    ],
)

logger.info(f"CORS configured for origins: {allowed_origins}")

# ---------------------------------------------------------------------------
# Middleware: request correlation ID (observability) + Athena cost headers
# ---------------------------------------------------------------------------

@app.middleware("http")
async def add_request_id(request: Request, call_next):
    request_id = str(uuid.uuid4())
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    return response


@app.middleware("http")
async def add_athena_cost_headers(request: Request, call_next):
    token = athena_stats.set(init_athena_stats())
    try:
        response = await call_next(request)
        stats = athena_stats.get() or {}
        bytes_scanned = int(stats.get("bytes_scanned") or 0)
        engine_ms = int(stats.get("engine_ms") or 0)
        queries = int(stats.get("queries") or 0)
        cache_status = stats.get("cache_status", "MISS")
        cost = (bytes_scanned / (1024 ** 4)) * ATHENA_COST_PER_TB_USD
        response.headers["X-Athena-Bytes-Scanned"] = str(bytes_scanned)
        response.headers["X-Athena-Engine-Ms"] = str(engine_ms)
        response.headers["X-Athena-Queries"] = str(queries)
        response.headers["X-Athena-Cost-Usd"] = f"{cost:.6f}"
        response.headers["X-Cache-Status"] = cache_status
        return response
    finally:
        athena_stats.reset(token)


# ---------------------------------------------------------------------------
# Routers and bare endpoints
# ---------------------------------------------------------------------------

# Include API routers (all routes are protected by require_api_key dependency
# registered inside the router itself — see api/routes/dashboard.py)
app.include_router(dashboard.router, prefix="/api", tags=["Dashboard"])


@app.get("/")
async def root():
    return {"message": "Dashboard API is running"}


@app.get("/api/health")
async def health_check():
    """Health check — verifies database connectivity. No auth required."""
    try:
        db_status = await asyncio.to_thread(dashboard.db_service.check_connection)
        if db_status["status"] == "unhealthy":
            raise HTTPException(
                status_code=503,
                detail={
                    "status": "unhealthy",
                    "database": db_status,
                    "message": "Database connectivity check failed",
                },
            )
        return {"status": "healthy", "database": db_status, "message": "All systems operational"}
    except DatabaseError as e:
        raise HTTPException(
            status_code=503,
            detail={"status": "unhealthy", "message": "Database connectivity check failed"},
        )
    except HTTPException:
        raise
    except Exception:
        logger.exception("Health check failed")
        raise HTTPException(
            status_code=503,
            detail={"status": "unhealthy", "message": "Health check failed"},
        )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
