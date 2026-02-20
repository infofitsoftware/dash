"""
Dashboard API routes — Athena-first queries over S3 data lake.
All read endpoints use 600-second (10-minute) caching.
"""
import asyncio
import logging
import os
import re
from datetime import datetime, timedelta
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel

from api.auth import require_api_key
from api.models import Metric, TopUser, TimesData
from database_service import DatabaseService, DatabaseError
from cache import ttl_cache
from athena_stats import get_cumulative_stats

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")

# Cache TTL tiers (seconds)
TTL_AGGREGATE = 600    # 10 min  — dashboard card metrics
TTL_FILTER    = 3600   # 1 hour  — filter dropdown options (rarely change)
TTL_TABLE     = 120    # 2 min   — paginated table data
TTL_COMPUTED  = 900    # 15 min  — computed aggregates (peak hours, trends)
TTL_ALLTIME   = 86400  # 24 hours — global all-time totals (append-only, stable)

logger = logging.getLogger(__name__)

# Pagination defaults
DEFAULT_PAGE_SIZE = 25
MAX_PAGE_SIZE = 100

# Per-route rate limit for heavy multi-CTE Athena queries (configurable via env)
RATE_LIMIT_HEAVY = os.getenv("API_RATE_LIMIT_HEAVY", "10/minute")

class PaginatedResponse(BaseModel):
    """Generic paginated response wrapper."""
    data: List
    total: int
    page: int
    page_size: int
    total_pages: int

from rate_limit import limiter

router = APIRouter(dependencies=[Depends(require_api_key)])
db_service = DatabaseService()

ATHENA_COST_PER_TB_USD = float(os.getenv("ATHENA_COST_PER_TB_USD", "5.0"))

@ttl_cache(TTL_ALLTIME)
async def _get_alltime_metrics() -> dict:
    """Cache global all-time totals for 24 h to avoid repeated full-table Athena scans."""
    return await asyncio.to_thread(db_service.get_alltime_metrics)

@router.get("/athena-stats")
async def get_athena_stats():
    """Cumulative Athena query stats since server start (debug endpoint)."""
    stats = get_cumulative_stats()
    bytes_scanned = stats["bytes_scanned"]
    cost = (bytes_scanned / (1024 ** 4)) * ATHENA_COST_PER_TB_USD
    return {
        "bytes_scanned": bytes_scanned,
        "engine_ms": stats["engine_ms"],
        "queries": stats["queries"],
        "cost_usd": round(cost, 6),
    }

MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
               "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

def _validate_date(value: Optional[str], param_name: str) -> Optional[str]:
    """Validate a YYYY-MM-DD date string."""
    if value is None:
        return None
    if not _DATE_RE.match(value):
        raise HTTPException(status_code=400, detail={"error": "invalid_parameter", "message": f"{param_name} must be YYYY-MM-DD format"})
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=400, detail={"error": "invalid_parameter", "message": f"{param_name} is not a valid date"})
    return value

def _validate_month(value: Optional[str], param_name: str) -> Optional[str]:
    """Validate a YYYY-MM month string."""
    if value is None:
        return None
    if not _MONTH_RE.match(value):
        raise HTTPException(status_code=400, detail={"error": "invalid_parameter", "message": f"{param_name} must be YYYY-MM format"})
    return value

def _resolve_dates(
    start_date: Optional[str],
    end_date: Optional[str],
    start_month: Optional[str],
    end_month: Optional[str],
) -> tuple[Optional[str], Optional[str]]:
    """Convert month-range params to date-range when appropriate."""
    start_date = _validate_date(start_date, "start_date")
    end_date = _validate_date(end_date, "end_date")
    start_month = _validate_month(start_month, "start_month")
    end_month = _validate_month(end_month, "end_month")

    if start_month and end_month and not start_date and not end_date:
        start_date = f"{start_month}-01"
        year, month = end_month.split("-")
        month_int = int(month)
        if month_int == 12:
            last_day = 31
        else:
            last_day = (datetime(int(year), month_int + 1, 1) - timedelta(days=1)).day
        end_date = f"{end_month}-{last_day:02d}"
    return start_date, end_date

def _parse_datetime_safe(value, context: str = "") -> Optional[datetime]:
    """Parse a datetime value safely, logging warnings on failure."""
    if not value:
        return None
    try:
        s = str(value)
        if "T" in s:
            return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
        return datetime.strptime(s[:19], "%Y-%m-%d %H:%M:%S")
    except (ValueError, TypeError) as e:
        logger.warning(f"Failed to parse datetime (context={context}): {e}")
        return None

def _safe(value):
    return 0 if value is None else value

TENANT_ALL_TOKENS = {"all", "all-tenants", "all_tenants", "*"}

def _normalize_location(location: Optional[str]) -> Optional[str]:
    if location is None:
        return None
    normalized = str(location).strip()
    if not normalized:
        return None
    if normalized.lower() in TENANT_ALL_TOKENS:
        return None
    return normalized

def _require_location(location: Optional[str]) -> Optional[str]:
    if location is None or not str(location).strip():
        raise HTTPException(
            status_code=400,
            detail={
                "error": "tenant_required",
                "message": "Tenant (location) is required for this endpoint. Use location=all for all tenants."
            },
        )
    return _normalize_location(location)

# ---------------------------------------------------------------------------
# Consolidated page-level endpoints (single Athena query per page)
# ---------------------------------------------------------------------------

@router.get("/overview")
@limiter.limit(RATE_LIMIT_HEAVY)
@ttl_cache(TTL_AGGREGATE)
async def get_overview(
    request: Request,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
    top_tenants_limit: int = Query(10, ge=1, le=50),
):
    """Consolidated Overview page data: metrics + top tenants + weekly new users.
    Executes a single Athena query instead of 7 separate ones."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)

    try:
        data = await asyncio.to_thread(
            db_service.get_overview_consolidated,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
            top_tenants_limit=top_tenants_limit,
        )
    except DatabaseError as e:
        logger.error(f"get_overview failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load overview data"})
    except Exception as e:
        logger.exception("get_overview failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    summary = data["summary"]
    peak_hours = data["peak_hours"]
    peak_days = data["peak_days"]
    audio_dist = data["audio_dist"]
    retention = data["retention"]
    tenant_retention = data["tenant_retention"]

    # Merge all-time metrics from the long-lived 24h cache (avoids full-table scan on every request)
    try:
        alltime = await _get_alltime_metrics()
        summary["total_users_all_time"] = alltime.get("total_users_all_time") or 0
        summary["total_tenants_all_time"] = alltime.get("total_tenants_all_time") or 0
    except Exception:
        logger.warning("get_overview: all-time metrics unavailable, using 0 as fallback")
        summary.setdefault("total_users_all_time", 0)
        summary.setdefault("total_tenants_all_time", 0)

    # Calculate derived metrics (same logic as /metrics endpoint)
    total_sessions = _safe(summary.get("total_scribe_sessions"))
    total_active = _safe(summary.get("total_active_users"))
    avg_sessions_per_user = round(total_sessions / total_active, 2) if total_active > 0 else 0.0

    # Busiest Hour
    peak_hour = max(peak_hours, key=lambda x: x.get("event_count", 0)) if peak_hours else {}
    peak_hour_label = f"{peak_hour.get('hour_of_day', 0):02d}:00" if peak_hour else "N/A"
    peak_hour_users = peak_hour.get("unique_users", 0) if peak_hour else 0
    peak_hour_events = peak_hour.get("event_count", 0) if peak_hour else 0

    # Busiest Day
    peak_day = max(peak_days, key=lambda x: x.get("event_count", 0)) if peak_days else {}
    day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    peak_day_name = day_names[peak_day.get("day_of_week", 1) - 1] if peak_day else "N/A"
    peak_day_sessions = peak_day.get("unique_sessions", 0) if peak_day else 0
    peak_day_users = peak_day.get("unique_users", 0) if peak_day else 0

    # Typical Session Length
    mode_bucket_data = max(audio_dist, key=lambda x: x.get("session_count", 0)) if audio_dist else {}
    mode_bucket = mode_bucket_data.get("duration_bucket", "N/A") if mode_bucket_data else "N/A"
    total_audio_sessions = sum(r.get("session_count", 0) for r in audio_dist) if audio_dist else 0
    mode_pct = round(mode_bucket_data.get("session_count", 0) / total_audio_sessions * 100) if total_audio_sessions > 0 else 0

    # User Retention
    retention_rate = retention.get("retention_rate", 0)
    retained_users = retention.get("retained_users", 0)
    users_last_week = retention.get("users_last_week", 0)

    # Tenant Retention
    tenant_retention_rate = tenant_retention.get("retention_rate_percent", 0)
    tenant_retained = tenant_retention.get("retained_tenants_count", 0)
    tenant_prev = tenant_retention.get("previous_active_tenants_count", 0)

    metrics = [
        {
            "label": "Total Tenants (All-Time)",
            "value": _safe(summary.get("total_tenants_all_time")),
            "change": 0.0,
            "trend": "neutral",
            "subtext": "All-time distinct organizations",
            "helper": "Total number of distinct tenant organizations ever recorded. This metric ignores date filters."
        },
        {
            "label": "Total Users (All-Time)",
            "value": _safe(summary.get("total_users_all_time")),
            "change": 0.0,
            "trend": "neutral",
            "subtext": "All-time distinct users",
            "helper": "Total number of distinct users ever recorded. This metric ignores date filters."
        },
        {
            "label": "Active Tenants",
            "value": _safe(summary.get("total_hospitals")),
            "change": 0.0,
            "trend": "neutral",
            "subtext": "Organizations active in selected period",
            "helper": "Count of distinct tenant organizations with at least one session in the selected period."
        },
        {
            "label": "New Tenants (Period)",
            "value": _safe(summary.get("new_tenants_this_period")),
            "change": 0.0,
            "trend": "neutral",
            "helper": "Tenants whose first-ever session occurred during the selected period. Requires historical scan."
        },
        {
            "label": "New Users (Period)",
            "value": _safe(summary.get("new_users_this_week")),
            "change": 0.0,
            "trend": "neutral",
            "helper": "Users who had their first-ever session during the selected period."
        },
        {
            "label": "Total Scribe Sessions",
            "value": total_sessions,
            "change": 0.0,
            "trend": "neutral",
            "subtext": "All completed transcriptions",
            "helper": "Total transcription sessions completed across all users and tenants in the selected period."
        },
        {
            "label": "Avg Sessions per User",
            "value": avg_sessions_per_user,
            "change": 0.0,
            "trend": "neutral",
            "precision": 2,
            "subtext": "Total sessions \u00f7 active users",
            "helper": "Average engagement intensity: total sessions divided by users who had at least one session in the selected period."
        },
        {
            "label": "Busiest Hour",
            "value": peak_hour_label,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{peak_hour_users} users, {peak_hour_events} events",
            "helper": "Hour of day with the most activity in the selected period."
        },
        {
            "label": "Busiest Day",
            "value": peak_day_name,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{peak_day_sessions} sessions, {peak_day_users} users",
            "helper": "Day of the week with the most activity in the selected period."
        },
        {
            "label": "Typical Session Length",
            "value": mode_bucket,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{mode_pct}% of sessions",
            "helper": "Most common audio duration range across all sessions."
        },
        {
            "label": "Avg Audio Duration",
            "value": _safe(summary.get("avg_audio_duration")),
            "change": 0.0,
            "trend": "neutral",
            "unit": "min",
            "helper": "Average length of audio per session."
        },
        {
            "label": "User Retention",
            "value": retention_rate,
            "change": 0.0,
            "trend": "neutral",
            "unit": "%",
            "subtext": f"{retained_users} of {users_last_week} users returned",
            "helper": "Percentage of users from the first half of the selected period who returned in the second half."
        },
        {
            "label": "Tenant Retention",
            "value": tenant_retention_rate,
            "change": 0.0,
            "trend": "neutral",
            "unit": "%",
            "subtext": f"{tenant_retained} of {tenant_prev} tenants returned",
            "helper": "Tenants active in both the selected period and the previous equal-length period. For short ranges, retention may be volatile."
        },
    ]

    # Top tenants
    top_tenants = [
        {
            "tenantId": r.get("tenant_id", ""),
            "totalTime": f"{r.get('total_time_minutes', 0):.1f} min" if r.get("total_time_minutes") else "0 min",
            "totalScribes": r.get("total_scribes", 0)
        }
        for r in data["top_tenants"]
    ]

    # Weekly new users
    weekly_new_users = [
        {
            "weekNumber": r.get("week_number", 0),
            "weekLabel": f"Week {r.get('week_number', 0)}",
            "newUsers": r.get("new_users", 0)
        }
        for r in data["weekly_new_users"]
    ]

    # Compute display month for the weekly chart (latest month in the range)
    if end_date:
        display_month = datetime.strptime(end_date[:7], "%Y-%m").strftime("%B %Y")
    else:
        display_month = datetime.now().strftime("%B %Y")

    return {
        "metrics": metrics,
        "topTenants": top_tenants,
        "weeklyNewUsers": weekly_new_users,
        "weeklyNewUsersMonth": display_month,
    }


@router.get("/adoption-consolidated")
@limiter.limit(RATE_LIMIT_HEAVY)
@ttl_cache(TTL_AGGREGATE)
async def get_adoption_consolidated(
    request: Request,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
    activation_trend_weeks: int = Query(12, ge=1, le=52),
):
    """Consolidated Adoption page data: activation rate + trend, edit rate,
    session funnel, tenant readiness. Executes a single Athena query."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)

    try:
        data = await asyncio.to_thread(
            db_service.get_adoption_consolidated,
            location=location, start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program,
        )
    except DatabaseError as e:
        logger.error(f"get_adoption_consolidated failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load adoption data"})
    except Exception as e:
        logger.exception("get_adoption_consolidated failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    # Compute tenant readiness badges (same logic as /adoption/tenant-readiness)
    now = datetime.now()
    tenant_readiness = []
    for r in data.get("tenant_readiness") or []:
        active_this_week = int(r.get("active_users_this_week") or 0)
        finalized_14d = int(r.get("finalized_14d") or 0)
        activation_rate = float(r.get("activation_rate") or 0)
        first_event = r.get("first_event_ever")

        is_new = False
        if first_event:
            first_dt = _parse_datetime_safe(first_event, context="adoption_consolidated.first_event")
            if first_dt:
                is_new = (now - first_dt).days <= 14

        if is_new:
            badge = "New"
        elif active_this_week > 0 and finalized_14d > 0 and activation_rate >= 50:
            badge = "Adopted"
        elif active_this_week > 0 and finalized_14d > 0:
            badge = "Ramping"
        else:
            badge = "At Risk"

        tenant_readiness.append({
            "tenantId": r.get("tenant_id"),
            "activeUsersThisWeek": active_this_week,
            "finalized14d": finalized_14d,
            "activationRate": activation_rate,
            "readiness": badge,
        })

    badge_order = {"At Risk": 0, "Ramping": 1, "New": 2, "Adopted": 3}
    tenant_readiness.sort(key=lambda t: badge_order.get(t["readiness"], 4))

    return {
        "activationRate": data["activation_rate"],
        "activationTrend": data["activation_trend"],
        "editRate": data["edit_rate"],
        "sessionFunnel": data["session_funnel"],
        "tenantReadiness": tenant_readiness,
    }


@router.get("/reports-consolidated")
@limiter.limit(RATE_LIMIT_HEAVY)
@ttl_cache(TTL_AGGREGATE)
async def get_reports_consolidated(
    request: Request,
    report_type: str = Query(..., description="Report type: 'weekly-usage' or 'tenant-activity'"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Consolidated Reports page data: report metrics + tenant summary + weekly trends.
    Executes a single Athena query instead of 3-5 separate ones."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)

    if report_type == "tenant-activity":
        location = _require_location(location)
    else:
        location = _normalize_location(location)

    try:
        data = await asyncio.to_thread(
            db_service.get_reports_consolidated,
            report_type=report_type, location=location,
            start_date=start_date, end_date=end_date,
        )
    except DatabaseError as e:
        logger.error(f"get_reports_consolidated failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load reports data"})
    except Exception as e:
        logger.exception("get_reports_consolidated failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    return {
        "reportMetrics": data["report_metrics"],
        "tenantSummary": data["tenant_summary"],
        "weeklyTrends": data["weekly_trends"],
        "appUsageTrends": data.get("app_usage_trends", []),
    }


@router.get("/sessions-by-app")
@ttl_cache(TTL_AGGREGATE)
async def get_sessions_by_app(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    app: Optional[str] = None,
):
    """Get BVS sessions grouped by year, week, tenant, and app."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    try:
        rows = await asyncio.to_thread(
            db_service.get_sessions_by_app,
            start_date=start_date, end_date=end_date, app_filter=app,
        )
    except DatabaseError as e:
        logger.error(f"get_sessions_by_app failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load sessions by app"})
    except Exception as e:
        logger.exception("get_sessions_by_app failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})
    return rows


# ---------------------------------------------------------------------------
# Dashboard main cards (legacy individual endpoints)
# ---------------------------------------------------------------------------

@router.get("/metrics", response_model=List[Metric])
@limiter.limit(RATE_LIMIT_HEAVY)
@ttl_cache(TTL_AGGREGATE)
async def get_metrics(
    request: Request,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    # Date defaults and bounding are now handled by _build_filter_clause()

    # Run all 5 DB queries in parallel; return_exceptions so one failure doesn't abort all
    _results = await asyncio.gather(
        asyncio.to_thread(
            db_service.get_metrics_summary,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        ),
        asyncio.to_thread(db_service.get_peak_hours, start_date=start_date, end_date=end_date, location=location),
        asyncio.to_thread(db_service.get_peak_days, start_date=start_date, end_date=end_date, location=location),
        asyncio.to_thread(db_service.get_audio_distribution, start_date=start_date, end_date=end_date, location=location),
        asyncio.to_thread(db_service.get_user_retention, location=location, start_date=start_date, end_date=end_date),
        return_exceptions=True,
    )
    _errors = [r for r in _results if isinstance(r, Exception)]
    if _errors:
        logger.error(f"get_metrics: {len(_errors)}/5 sub-queries failed: {_errors}")

    def _ok(r, default):
        return default if isinstance(r, Exception) else r

    summary    = _ok(_results[0], {})
    peak_hours = _ok(_results[1], [])
    peak_days  = _ok(_results[2], [])
    audio_dist = _ok(_results[3], [])
    retention  = _ok(_results[4], {})

    # Calculate derived metrics
    total_sessions = _safe(summary.get("total_scribe_sessions"))
    total_active = _safe(summary.get("total_active_users"))
    avg_sessions_per_user = round(total_sessions / total_active, 2) if total_active > 0 else 0.0

    # Busiest Hour: find the hour with the most events
    peak_hour = max(peak_hours, key=lambda x: x.get("event_count", 0)) if peak_hours else {}
    peak_hour_label = f"{peak_hour.get('hour_of_day', 0):02d}:00" if peak_hour else "N/A"
    peak_hour_users = peak_hour.get("unique_users", 0) if peak_hour else 0
    peak_hour_events = peak_hour.get("event_count", 0) if peak_hour else 0

    # Busiest Day: find the day with the most events
    peak_day = max(peak_days, key=lambda x: x.get("event_count", 0)) if peak_days else {}
    day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    peak_day_name = day_names[peak_day.get("day_of_week", 1) - 1] if peak_day else "N/A"
    peak_day_sessions = peak_day.get("unique_sessions", 0) if peak_day else 0
    peak_day_users = peak_day.get("unique_users", 0) if peak_day else 0

    # Typical Session Length: find the most common audio duration bucket
    mode_bucket_data = max(audio_dist, key=lambda x: x.get("session_count", 0)) if audio_dist else {}
    mode_bucket = mode_bucket_data.get("duration_bucket", "N/A") if mode_bucket_data else "N/A"
    total_audio_sessions = sum(r.get("session_count", 0) for r in audio_dist) if audio_dist else 0
    mode_pct = round(mode_bucket_data.get("session_count", 0) / total_audio_sessions * 100) if total_audio_sessions > 0 else 0

    # User Retention
    retention_rate = retention.get("retention_rate", 0)
    retained_users = retention.get("retained_users", 0)
    users_last_week = retention.get("users_last_week", 0)

    # Return simplified 9-metric Overview with helper text
    return [
        # Operational Insights
        {
            "label": "Busiest Hour",
            "value": peak_hour_label,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{peak_hour_users} users, {peak_hour_events} events",
            "helper": "Hour of day with the most activity in the selected period. Helps identify optimal support and monitoring windows."
        },
        {
            "label": "New Users (Period)",
            "value": _safe(summary.get("new_users_this_week")),
            "change": 0.0,
            "trend": "neutral",
            "helper": "Users who had their first-ever session during the selected period."
        },
        {
            "label": "Busiest Day",
            "value": peak_day_name,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{peak_day_sessions} sessions, {peak_day_users} users",
            "helper": "Day of the week with the most activity in the selected period."
        },
        # Scale Metrics
        {
            "label": "Total Tenants",
            "value": _safe(summary.get("total_hospitals")),
            "change": 0.0,
            "trend": "neutral",
            "subtext": "Active organizations",
            "helper": "Count of distinct tenant organizations with recorded activity in the selected period."
        },
        {
            "label": "Total Scribe Sessions",
            "value": total_sessions,
            "change": 0.0,
            "trend": "neutral",
            "subtext": "All completed transcriptions",
            "helper": "Total transcription sessions completed across all users and tenants in the selected period."
        },
        {
            "label": "Avg Sessions per User",
            "value": avg_sessions_per_user,
            "change": 0.0,
            "trend": "neutral",
            "precision": 2,
            "subtext": "Total sessions ÷ active users",
            "helper": "Average engagement intensity: total sessions divided by users who had at least one session in the selected period."
        },
        # Consumption Metrics
        {
            "label": "Typical Session Length",
            "value": mode_bucket,
            "change": 0.0,
            "trend": "neutral",
            "subtext": f"{mode_pct}% of sessions",
            "helper": "Most common audio duration range across all sessions. Shows the typical session profile."
        },
        {
            "label": "Avg Audio Duration",
            "value": _safe(summary.get("avg_audio_duration")),
            "change": 0.0,
            "trend": "neutral",
            "unit": "min",
            "helper": "Average length of audio per session."
        },
        # Retention Metrics
        {
            "label": "User Retention",
            "value": retention_rate,
            "change": 0.0,
            "trend": "neutral",
            "unit": "%",
            "subtext": f"{retained_users} of {users_last_week} users returned",
            "helper": "Percentage of users from the first half of the selected period who returned in the second half. Measures user stickiness and ongoing engagement."
        },
    ]

@router.get("/top-users", response_model=List[TopUser])
@ttl_cache(TTL_AGGREGATE)
async def get_top_users(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(
            db_service.get_top_users,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_top_users failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load top users"})
    except Exception as e:
        logger.exception("get_top_users failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    return [
        {
            "name": f"User {r['user_id']}",
            "visits": r["visit_count"],
            "sessions": r.get("session_count", 0),
            "totalTime": f"{r.get('total_time_minutes', 0)} min",
            "tenant": r.get("tenant_id") or "Unknown",
        }
        for r in rows
    ]

@router.get("/top-tenants")
@ttl_cache(TTL_AGGREGATE)
async def get_top_tenants(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50, description="Number of tenants to return"),
):
    """Get top tenants by scribe sessions and audio time."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    try:
        rows = await asyncio.to_thread(
            db_service.get_top_tenants,
            start_date=start_date, end_date=end_date, limit=limit,
        )
    except DatabaseError as e:
        logger.error(f"get_top_tenants failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load top tenants"})
    except Exception as e:
        logger.exception("get_top_tenants failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    return [
        {
            "tenantId": r["tenant_id"],
            "totalTime": f"{r['total_time_minutes']:.1f} min" if r.get('total_time_minutes') else "0 min",
            "totalScribes": r["total_scribes"]
        }
        for r in rows
    ]

@router.get("/weekly-new-users")
@ttl_cache(TTL_COMPUTED)
async def get_weekly_new_users():
    """Get count of new users per week for the current month (resets monthly)."""
    try:
        rows = await asyncio.to_thread(db_service.get_weekly_new_users)
    except DatabaseError as e:
        logger.error(f"get_weekly_new_users failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load weekly new users"})
    except Exception as e:
        logger.exception("get_weekly_new_users failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    return [
        {
            "weekNumber": r["week_number"],
            "weekLabel": f"Week {r['week_number']}",
            "newUsers": r["new_users"]
        }
        for r in rows
    ]

@router.get("/times", response_model=List[TimesData])
@ttl_cache(TTL_AGGREGATE)
async def get_times(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(
            db_service.get_monthly_event_counts,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_times failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load times data"})
    except Exception as e:
        logger.exception("get_times failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    result = []
    for r in sorted(rows, key=lambda x: x.get("month_key", "")):
        mk = r.get("month_key", "")
        if not mk or "-" not in mk:
            continue
        year, month = mk.split("-")
        month_name = MONTH_NAMES[int(month) - 1]
        result.append({
            "month": f"{month_name} {year}",
            "recording": float(r.get("created_count") or 0),
            "processing": float(r.get("processed_count") or 0),
            "createdToSign": float(r.get("updated_count") or 0),
        })
    return result[-12:]

@router.get("/filter-options")
@ttl_cache(TTL_FILTER)
async def get_filter_options(location: Optional[str] = None):
    location = _normalize_location(location)
    try:
        return await asyncio.to_thread(db_service.get_filter_options, location=location)
    except DatabaseError as e:
        logger.error(f"get_filter_options failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load filter options"})
    except Exception as e:
        logger.exception("get_filter_options failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

# ---------------------------------------------------------------------------
# Detail / table endpoints (these still need raw rows)
# ---------------------------------------------------------------------------

@router.get("/audit-summary")
@ttl_cache(TTL_TABLE)
async def get_audit_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        data = await asyncio.to_thread(
            db_service.get_audit_summary_data,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location, limit=1000,
        )
    except DatabaseError as e:
        logger.error(f"get_audit_summary failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load audit summary"})
    except Exception as e:
        logger.exception("get_audit_summary failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    total = len(data)
    total_pages = (total + page_size - 1) // page_size
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size
    page_data = data[start_idx:end_idx]

    items = [
        {
            "date": str(d.get("audit_datetime", "")),
            "action": str(d.get("event_name", "")),
            "user": str(d.get("user_id", "")),
            "status": str(d.get("status", "")),
        }
        for d in page_data
    ]

    return {
        "data": items,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }

@router.get("/audit-user-summary")
@ttl_cache(TTL_TABLE)
async def get_audit_user_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """
    Get user status summary for audit trail - aggregated counts by user.
    Columns: user_id, queued_count, in_progress_count, finalized_count,
             total_actions, last_activity_time
    Default sort: in_progress_count DESC, then queued_count DESC
    """
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_audit_user_summary,
            start_date=start_date, end_date=end_date, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_audit_user_summary failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load audit user summary"})
    except Exception as e:
        logger.exception("get_audit_user_summary failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/audit-top-practitioners")
@ttl_cache(TTL_AGGREGATE)
async def get_audit_top_practitioners(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50, description="Number of practitioners to return"),
):
    """Get top practitioners by total action count for audit trail."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_audit_top_practitioners,
            start_date=start_date, end_date=end_date, location=location, limit=limit,
        )
    except DatabaseError as e:
        logger.error(f"get_audit_top_practitioners failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load top practitioners"})
    except Exception as e:
        logger.exception("get_audit_top_practitioners failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

# ---------------------------------------------------------------------------
# App Usage endpoints (replaces Service Usage for app-based grouping)
# ---------------------------------------------------------------------------

@router.get("/app-usage-summary")
@ttl_cache(TTL_AGGREGATE)
async def get_app_usage_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """
    Get app usage summary tiles data.
    Returns: total_apps_used, most_used_app, most_used_app_sessions, top_app_percentage
    """
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_app_usage_summary,
            start_date=start_date, end_date=end_date, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_app_usage_summary failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_app_usage_summary failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/app-usage")
@ttl_cache(TTL_AGGREGATE)
async def get_app_usage(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """
    Get app usage table/chart data.
    Returns: appName, totalSessions, uniqueUsers, totalAudioMinutes, lastUsedUtc
    Sorted by totalSessions DESC.
    """
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        rows = await asyncio.to_thread(
            db_service.get_app_usage,
            start_date=start_date, end_date=end_date, location=location,
        )
        return [
            {
                "appName": r.get("app_name", "Unknown"),
                "totalSessions": int(r.get("total_sessions", 0)),
                "uniqueUsers": int(r.get("unique_users", 0)),
                "totalAudioMinutes": float(r.get("total_audio_minutes", 0)),
                "lastUsedUtc": r.get("last_used_utc", "")
            }
            for r in rows
        ]
    except DatabaseError as e:
        logger.error(f"get_app_usage failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_app_usage failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/delivery-schedules")
@ttl_cache(TTL_AGGREGATE)
async def get_delivery_schedules(
    location: Optional[str] = None,
):
    """
    Get recurring reports configuration.
    This endpoint returns the list of officially supported recurring reports
    used for weekly and tenant-level usage tracking.
    """
    location = _require_location(location)

    # Calculate next Monday for weekly reports
    days_until_monday = (7 - datetime.now().weekday()) % 7 or 7
    next_monday = (datetime.now() + timedelta(days=days_until_monday)).strftime("%Y-%m-%d")

    # Calculate last Monday as the last generated date
    days_since_monday = datetime.now().weekday()
    last_monday = (datetime.now() - timedelta(days=days_since_monday)).strftime("%Y-%m-%d 08:00 UTC")

    # Define standard recurring reports
    schedules = [
        {
            "reportName": "Weekly Usage Summary",
            "metricsIncluded": "Weekly Active Users, All-time Unique Users, Total Sessions, Total Audio Minutes, App Usage Breakdown",
            "frequency": "Weekly",
            "nextDelivery": next_monday,
            "lastGenerated": last_monday,
            "status": "Active",
        },
        {
            "reportName": "Tenant Activity Report",
            "metricsIncluded": "Tenant-level Usage Summaries, Session Counts, User Counts, Audio Duration",
            "frequency": "Weekly",
            "nextDelivery": next_monday,
            "lastGenerated": last_monday,
            "status": "Active",
        },
        {
            "reportName": "BVS Sessions by App",
            "metricsIncluded": "Year, Week, Tenant ID, App, Total Sessions",
            "frequency": "Weekly",
            "nextDelivery": next_monday,
            "lastGenerated": last_monday,
            "status": "Active",
        },
    ]

    return {
        "data": schedules,
        "total": len(schedules),
        "page": 1,
        "page_size": 25,
        "total_pages": 1
    }

@router.get("/report-metrics")
@ttl_cache(TTL_AGGREGATE)
async def get_report_metrics(
    report_type: str = Query(..., description="Report type: 'weekly-usage' or 'tenant-activity'"),
    location: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
):
    """
    Get aggregated metrics for recurring reports.
    Returns computed metric values for display in the Reports tile.

    SCOPE RULES:
    - weekly-usage (GLOBAL): Ignores location parameter, aggregates all tenants
    - tenant-activity (TENANT): Requires location parameter
    """
    if report_type == "tenant-activity":
        location = _require_location(location)
    else:
        # GLOBAL report (weekly-usage) - NEVER filter by tenant
        location = None

    try:
        metrics = await asyncio.to_thread(
            db_service.get_report_metrics,
            report_type=report_type,
            location=location,
            start_date=start_date,
            end_date=end_date,
        )
        return metrics
    except DatabaseError as e:
        logger.error(f"get_report_metrics failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_report_metrics failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/practitioner-service-usage")
@ttl_cache(TTL_TABLE)
async def get_practitioner_service_usage(
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
):
    location = _require_location(location)
    try:
        rows = await asyncio.to_thread(
            db_service.get_practitioner_usage,
            practitioner=practitioner, program=program, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_practitioner_service_usage failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_practitioner_service_usage failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    practitioners = []
    for r in rows:
        dur = float(r.get("total_duration", 0))
        hours = int(dur / 3600)
        mins = int((dur % 3600) / 60)
        total_time = f"{hours}h {mins}m" if hours > 0 else f"{mins}m"
        practitioners.append({
            "practitionerName": f"User {r['user_id']}",
            "visits": int(r.get("visits", 0)),
            "totalTime": total_time,
            "lastActive": r.get("last_active", ""),
        })

    total = len(practitioners)
    total_pages = (total + page_size - 1) // page_size
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size

    return {
        "data": practitioners[start_idx:end_idx],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }

@router.get("/practitioner-engagement")
@ttl_cache(TTL_TABLE)
async def get_practitioner_engagement(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
):
    """
    Get practitioner engagement summary with completion metrics.
    Requires tenant selection.
    Returns: practitionerId, completedSessions, activeDays30d, sessionsPerActiveDay,
             completionRatio, lastActiveUtc, recencyBadge
    """
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)

    try:
        rows = await asyncio.to_thread(
            db_service.get_practitioner_engagement,
            start_date=start_date, end_date=end_date, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_practitioner_engagement failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_practitioner_engagement failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    # Format response with recency badges
    now = datetime.now()
    practitioners = []
    for r in rows:
        last_active = r.get("last_active_utc")
        recency_badge = None
        if last_active:
            last_active_dt = _parse_datetime_safe(last_active, context="practitioner_engagement.last_active")
            if last_active_dt:
                days_ago = (now - last_active_dt).days
                if days_ago == 0:
                    recency_badge = "Today"
                elif days_ago <= 7:
                    recency_badge = "This Week"
                elif days_ago > 30:
                    recency_badge = "Inactive"

        practitioners.append({
            "practitionerId": r.get("user_id"),
            "completedSessions": int(r.get("completed_sessions") or 0),
            "startedSessions": int(r.get("started_sessions") or 0),
            "activeDays30d": int(r.get("active_days_30d") or 0),
            "sessionsPerActiveDay": float(r.get("sessions_per_active_day") or 0),
            "completionRatio": float(r.get("completion_ratio") or 0),
            "lastActiveUtc": str(last_active or ""),
            "recencyBadge": recency_badge,
        })

    # Pagination
    total = len(practitioners)
    total_pages = (total + page_size - 1) // page_size
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size

    return {
        "data": practitioners[start_idx:end_idx],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }

@router.get("/practitioner-chart")
@ttl_cache(TTL_AGGREGATE)
async def get_practitioner_chart(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50, description="Number of practitioners to return"),
):
    """
    Get top practitioners by completed sessions for chart display.
    Requires tenant selection.
    """
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)

    try:
        rows = await asyncio.to_thread(
            db_service.get_practitioner_chart_data,
            start_date=start_date, end_date=end_date, location=location, limit=limit,
        )
    except DatabaseError as e:
        logger.error(f"get_practitioner_chart failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_practitioner_chart failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    return [
        {
            "practitionerId": r.get("user_id"),
            "completedSessions": int(r.get("completed_sessions") or 0),
        }
        for r in rows
    ]

@router.get("/unsigned-notes")
@ttl_cache(TTL_TABLE)
async def get_unsigned_notes(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        unsigned = await asyncio.to_thread(
            db_service.get_unsigned_notes_data,
            start_date=start_date, end_date=end_date,
            user_id=practitioner, program=program, location=location, limit=1000,
        )
    except DatabaseError as e:
        logger.error(f"get_unsigned_notes failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_unsigned_notes failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})
    notes = []
    for d in unsigned:
        created = d.get("creation_datetime")
        days_pending = 0
        if created:
            created_dt = _parse_datetime_safe(created, context="unsigned_notes.creation_datetime")
            if created_dt:
                days_pending = (datetime.now() - created_dt).days

        notes.append({
            "noteId": str(d.get("session_id", "")),
            "practitioner": str(d.get("user_id", "")),
            "createdDate": str(created or ""),
            "daysPending": days_pending,
        })

    sorted_notes = sorted(notes, key=lambda x: x["daysPending"], reverse=True)
    total = len(sorted_notes)
    total_pages = (total + page_size - 1) // page_size
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size

    return {
        "data": sorted_notes[start_idx:end_idx],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }

@router.get("/all-data")
@ttl_cache(TTL_TABLE)
async def get_all_dashboard_data(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    status: Optional[str] = None,
    user_id: Optional[str] = None,
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
):
    try:
        data = await asyncio.to_thread(
            db_service.get_all_data,
            limit=1000, start_date=start_date, end_date=end_date,
            status=status, user_id=user_id,
        )
    except DatabaseError as e:
        logger.error(f"get_all_dashboard_data failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_all_dashboard_data failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

    # Filter to safe fields only - exclude patient data for privacy
    SAFE_FIELDS = ['tenant_id', 'user_id', 'session_id', 'event_name', 'status',
                   'app', 'note_format', 'audio_duration', 'creation_datetime', 'audit_datetime']
    filtered_data = [{k: d.get(k) for k in SAFE_FIELDS if k in d} for d in data]

    total = len(filtered_data)
    total_pages = (total + page_size - 1) // page_size
    start_idx = (page - 1) * page_size
    end_idx = start_idx + page_size

    return {
        "success": True,
        "data": filtered_data[start_idx:end_idx],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages
    }

# ---------------------------------------------------------------------------
# Adoption & Analytics endpoints (NEW)
# ---------------------------------------------------------------------------

@router.get("/adoption/activation-rate")
@ttl_cache(TTL_AGGREGATE)
async def get_adoption_activation_rate(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get user-level activation rate: % of users who started a session and finalized one."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_activation_rate,
            location=location, start_date=start_date, end_date=end_date,
        )
    except DatabaseError as e:
        logger.error(f"get_adoption_activation_rate failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_activation_rate failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/activation-trend")
@ttl_cache(TTL_COMPUTED)
async def get_adoption_activation_trend(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get weekly activation rate trend within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_activation_trend, start_date=start_date, end_date=end_date, location=location)
    except DatabaseError as e:
        logger.error(f"get_adoption_activation_trend failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_activation_trend failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/edit-rate")
@ttl_cache(TTL_AGGREGATE)
async def get_adoption_edit_rate(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get note edit rate: % of finalized sessions where the AI summary was edited."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_note_edit_rate,
            location=location, start_date=start_date, end_date=end_date,
        )
    except DatabaseError as e:
        logger.error(f"get_adoption_edit_rate failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_edit_rate failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/tenant-readiness")
@ttl_cache(TTL_AGGREGATE)
async def get_adoption_tenant_readiness(
    location: Optional[str] = None,
):
    """Get tenant adoption readiness with health badges."""
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(db_service.get_tenant_adoption_readiness, location=location)
        now = datetime.now()
        tenants = []
        for r in rows:
            active_this_week = int(r.get("active_users_this_week") or 0)
            finalized_14d = int(r.get("finalized_14d") or 0)
            activation_rate = float(r.get("activation_rate") or 0)
            first_event = r.get("first_event_ever")

            # Determine readiness badge
            is_new = False
            if first_event:
                first_dt = _parse_datetime_safe(first_event, context="tenant_readiness.first_event")
                if first_dt:
                    is_new = (now - first_dt).days <= 14

            if is_new:
                badge = "New"
            elif active_this_week > 0 and finalized_14d > 0 and activation_rate >= 50:
                badge = "Adopted"
            elif active_this_week > 0 and finalized_14d > 0:
                badge = "Ramping"
            else:
                badge = "At Risk"

            tenants.append({
                "tenantId": r.get("tenant_id"),
                "activeUsersThisWeek": active_this_week,
                "finalized14d": finalized_14d,
                "activationRate": activation_rate,
                "readiness": badge,
            })

        # Sort: At Risk first, then Ramping, New, Adopted
        badge_order = {"At Risk": 0, "Ramping": 1, "New": 2, "Adopted": 3}
        tenants.sort(key=lambda t: badge_order.get(t["readiness"], 4))
        return tenants
    except DatabaseError as e:
        logger.error(f"get_adoption_tenant_readiness failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_tenant_readiness failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/retention")
@ttl_cache(TTL_AGGREGATE)
async def get_adoption_retention(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get user retention metrics within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_user_retention, location=location, start_date=start_date, end_date=end_date)
    except DatabaseError as e:
        logger.error(f"get_adoption_retention failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_retention failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/cohorts")
@ttl_cache(TTL_COMPUTED)
async def get_adoption_cohorts(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get user adoption cohorts (when users first joined) within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_user_cohorts, start_date=start_date, end_date=end_date, location=location)
    except DatabaseError as e:
        logger.error(f"get_adoption_cohorts failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_cohorts failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/daily-active")
@ttl_cache(TTL_COMPUTED)
async def get_daily_active_users(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get daily active users trend within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_daily_active_users, start_date=start_date, end_date=end_date, location=location)
    except DatabaseError as e:
        logger.error(f"get_daily_active_users failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_daily_active_users failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/users")
@ttl_cache(TTL_TABLE)
async def get_adoption_users(
    page: int = Query(1, ge=1, description="Page number"),
    page_size: int = Query(DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE, description="Items per page"),
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get user adoption data with first activity, total sessions, last active."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_adoption_users, page=page, page_size=page_size, location=location, start_date=start_date, end_date=end_date)
    except DatabaseError as e:
        logger.error(f"get_adoption_users failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_adoption_users failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/retention-trend")
@ttl_cache(TTL_COMPUTED)
async def get_retention_trend(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get weekly retention rate trend within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_retention_trend, start_date=start_date, end_date=end_date, location=location)
    except DatabaseError as e:
        logger.error(f"get_retention_trend failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_retention_trend failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/adoption/cumulative-users")
@ttl_cache(TTL_COMPUTED)
async def get_cumulative_users(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get cumulative user growth over time within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(db_service.get_cumulative_users, start_date=start_date, end_date=end_date, location=location)
    except DatabaseError as e:
        logger.error(f"get_cumulative_users failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_cumulative_users failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/peak-hours")
@ttl_cache(TTL_COMPUTED)
async def get_peak_hours(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get usage distribution by hour of day within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(db_service.get_peak_hours, start_date=start_date, end_date=end_date, location=location)
        # Map hour numbers to readable labels
        return [
            {
                "hour": r.get("hour_of_day"),
                "label": f"{r.get('hour_of_day'):02d}:00",
                "events": r.get("event_count", 0),
                "users": r.get("unique_users", 0),
                "sessions": r.get("unique_sessions", 0),
            }
            for r in rows
        ]
    except DatabaseError as e:
        logger.error(f"get_peak_hours failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_peak_hours failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/peak-days")
@ttl_cache(TTL_COMPUTED)
async def get_peak_days(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get usage distribution by day of week within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    day_names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    try:
        rows = await asyncio.to_thread(db_service.get_peak_days, start_date=start_date, end_date=end_date, location=location)
        return [
            {
                "dayOfWeek": r.get("day_of_week"),
                "dayName": day_names[r.get("day_of_week", 1) - 1] if r.get("day_of_week") else "Unknown",
                "events": r.get("event_count", 0),
                "users": r.get("unique_users", 0),
                "sessions": r.get("unique_sessions", 0),
            }
            for r in rows
        ]
    except DatabaseError as e:
        logger.error(f"get_peak_days failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_peak_days failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/session-funnel")
@ttl_cache(TTL_AGGREGATE)
async def get_session_funnel(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    practitioner: Optional[str] = None,
    program: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get session progression through lifecycle stages."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_session_funnel,
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
    except DatabaseError as e:
        logger.error(f"get_session_funnel failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_session_funnel failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/app-usage-trend")
@ttl_cache(TTL_COMPUTED)
async def get_app_usage_trend(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get app usage (bellsnotes vs mednote) over time within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(db_service.get_app_usage_trend, start_date=start_date, end_date=end_date, location=location)
        # Group by month for stacked chart format
        monthly_data = {}
        for r in rows:
            month = r.get("month")
            app = r.get("app", "unknown")
            if month not in monthly_data:
                monthly_data[month] = {"month": month}
            monthly_data[month][app] = r.get("event_count", 0)
            monthly_data[month][f"{app}_users"] = r.get("unique_users", 0)
        return sorted(monthly_data.values(), key=lambda x: x.get("month", ""))
    except DatabaseError as e:
        logger.error(f"get_app_usage_trend failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_app_usage_trend failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/error-analysis")
@ttl_cache(TTL_COMPUTED)
async def get_error_analysis(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100, description="Max number of error types to return"),
):
    """Get breakdown of errors for debugging within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(db_service.get_error_analysis, start_date=start_date, end_date=end_date, location=location, limit=limit)
        return [
            {
                "errorType": r.get("error_type", "Unknown"),
                "count": r.get("error_count", 0),
                "affectedHospitals": r.get("affected_hospitals", 0),
                "affectedUsers": r.get("affected_users", 0),
                "lastOccurrence": str(r.get("last_occurrence", "")),
            }
            for r in rows
        ]
    except DatabaseError as e:
        logger.error(f"get_error_analysis failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_error_analysis failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/audio-distribution")
@ttl_cache(TTL_COMPUTED)
async def get_audio_distribution(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    """Get audio duration distribution by bucket within selected period."""
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        rows = await asyncio.to_thread(db_service.get_audio_distribution, start_date=start_date, end_date=end_date, location=location)
        return [
            {
                "bucket": r.get("duration_bucket", "Unknown"),
                "count": r.get("session_count", 0),
                "avgMinutes": r.get("avg_minutes", 0),
            }
            for r in rows
        ]
    except DatabaseError as e:
        logger.error(f"get_audio_distribution failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_audio_distribution failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

# ---------------------------------------------------------------------------
# Weekly section endpoints
# ---------------------------------------------------------------------------

@router.get("/weekly/summary")
@ttl_cache(TTL_AGGREGATE)
async def get_weekly_summary(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _require_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_weekly_tenant_summary,
            location=location, start_date=start_date, end_date=end_date,
        )
    except DatabaseError as e:
        logger.error(f"get_weekly_summary failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_weekly_summary failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})

@router.get("/weekly/trends")
@ttl_cache(TTL_AGGREGATE)
async def get_weekly_trends(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    start_month: Optional[str] = None,
    end_month: Optional[str] = None,
    location: Optional[str] = None,
):
    start_date, end_date = _resolve_dates(start_date, end_date, start_month, end_month)
    location = _normalize_location(location)
    try:
        return await asyncio.to_thread(
            db_service.get_weekly_user_trends,
            location=location, start_date=start_date, end_date=end_date,
        )
    except DatabaseError as e:
        logger.error(f"get_weekly_trends failed: {e.message}")
        raise HTTPException(status_code=500, detail={"error": "database_error", "message": "Failed to load data"})
    except Exception as e:
        logger.exception("get_weekly_trends failed")
        raise HTTPException(status_code=500, detail={"error": "internal_error", "message": "An unexpected error occurred"})
