"""
Athena Data Service
Queries AWS Athena over S3 parquet files in the clinical_audit_db database.

ARCHITECTURE RULE:
All analytics queries must derive from `_build_filter_clause()`
unless explicitly marked as fixed-window metric.
"""
import json
import logging
import os
import time
from ast import literal_eval
from datetime import datetime, timedelta
from pathlib import Path
from typing import Dict, List, Optional
import boto3
from dotenv import load_dotenv
from pyathena import connect
from pyathena.cursor import DictCursor
from athena_stats import add_athena_stats

logger = logging.getLogger(__name__)

# Tenant exclusion SQL fragment — exclude internal/test tenants from all aggregates.
# Usage in SQL: AND {TENANT_EXCLUSION_SQL}
TENANT_EXCLUSION_SQL = (
    "NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')"
)


class DatabaseError(Exception):
    """Custom exception for database errors with clear messages."""

    def __init__(self, message: str, original_error: Exception = None):
        self.message = message
        self.original_error = original_error
        super().__init__(self.message)


ROOT_ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ROOT_ENV_PATH)


class DatabaseService:

    DEFAULT_LOOKBACK_DAYS = 30
    MAX_RANGE_DAYS = 180

    @staticmethod
    def _validate_int(value, name: str, min_val: int = 1, max_val: int = 365) -> int:
        """Validate and coerce a numeric parameter to a safe integer for SQL interpolation."""
        if not isinstance(value, int):
            raise ValueError(f"{name} must be an integer")
        if value < min_val or value > max_val:
            raise ValueError(f"{name} must be between {min_val} and {max_val}")
        return value

    EXPORT_COLUMNS = [
        'tenant_id', 'user_id', 'session_id', 'event_name', 'status',
        'app', 'note_format', 'audio_duration', 'creation_datetime', 'audit_datetime',
    ]

    def __init__(self):
        self.aws_region = os.getenv("AWS_REGION")
        self.database = os.getenv("ATHENA_DATABASE")
        self.table_name = os.getenv("ATHENA_TABLE")
        self.workgroup = os.getenv("ATHENA_WORKGROUP")
        self.s3_staging_dir = os.getenv("ATHENA_OUTPUT_S3", "").strip() or None

        # Validate all required env vars are present
        required = {
            "AWS_REGION": self.aws_region,
            "ATHENA_DATABASE": self.database,
            "ATHENA_TABLE": self.table_name,
            "ATHENA_WORKGROUP": self.workgroup,
            "ATHENA_OUTPUT_S3": self.s3_staging_dir,
        }
        missing = [k for k, v in required.items() if not v]
        if missing:
            raise ValueError(
                f"Missing required environment variables: {', '.join(missing)}. "
                f"Check your .env file in the project root."
            )

        # Uses AWS SSO credentials from environment (AWS_PROFILE) or default credential chain
        self.session = boto3.Session(region_name=self.aws_region)
        self.athena_client = self.session.client("athena", region_name=self.aws_region)
        self.enable_athena_stats = os.getenv("ATHENA_STATS_ENABLED", "true").lower() in ("1", "true", "yes")

        # Athena result reuse (engine v3 required)
        self.result_reuse_enabled = os.getenv("ATHENA_RESULT_REUSE", "true").lower() in ("1", "true", "yes")
        self.result_reuse_minutes = int(os.getenv("ATHENA_RESULT_REUSE_MINUTES", "480"))

    @property
    def _fqtn(self) -> str:
        """Fully-qualified table name for queries."""
        return f'"{self.database}"."{self.table_name}"'

    def get_connection(self):
        # If no S3 output specified, let the workgroup's default handle it
        connect_kwargs = {
            "region_name": self.aws_region,
            "work_group": self.workgroup,
            "cursor_class": DictCursor,
            "boto3_session": self.session,
        }
        if self.s3_staging_dir:
            connect_kwargs["s3_staging_dir"] = self.s3_staging_dir
        if self.result_reuse_enabled:
            connect_kwargs["result_reuse_enable"] = True
            connect_kwargs["result_reuse_minutes"] = self.result_reuse_minutes
        return connect(**connect_kwargs)

    _RETRY_MAX_ATTEMPTS = 3

    def _execute_query(self, query: str, params: Optional[Dict] = None) -> List[Dict]:
        """Execute a query with timing logs, retry on transient Athena errors."""
        query_preview = query[:100].replace('\n', ' ').strip()
        for attempt in range(self._RETRY_MAX_ATTEMPTS):
            conn = self.get_connection()
            start_time = time.time()
            try:
                cursor = conn.cursor()
                cursor.execute(query, params or {})
                results = cursor.fetchall()
                query_id = getattr(cursor, "query_id", None) or getattr(cursor, "_query_execution_id", None)
                if self.enable_athena_stats and query_id:
                    stats = self._fetch_query_stats(query_id)
                    add_athena_stats(
                        bytes_scanned=stats.get("bytes_scanned", 0),
                        engine_ms=stats.get("engine_ms", 0),
                        queries=1,
                    )
                cursor.close()
                elapsed_ms = (time.time() - start_time) * 1000
                row_count = len(results)
                logger.info(f"Query completed: {elapsed_ms:.0f}ms, {row_count} rows | {query_preview}...")
                return [dict(row) for row in results]
            except Exception as e:
                elapsed_ms = (time.time() - start_time) * 1000
                # Retry only on transient Athena internal errors
                is_transient = "INTERNAL_ERROR" in str(e)
                if is_transient and attempt < self._RETRY_MAX_ATTEMPTS - 1:
                    logger.warning(
                        f"Query failed (attempt {attempt + 1}/{self._RETRY_MAX_ATTEMPTS}), "
                        f"retrying immediately: {str(e)} | {query_preview}..."
                    )
                    continue
                logger.error(f"Query failed after {elapsed_ms:.0f}ms: {str(e)} | {query_preview}...")
                raise DatabaseError(f"Database query failed: {str(e)}", original_error=e)
            finally:
                conn.close()

    def _fetch_query_stats(self, query_id: str) -> Dict[str, int]:
        if not self.athena_client:
            return {}
        try:
            response = self.athena_client.get_query_execution(QueryExecutionId=query_id)
            stats = response.get("QueryExecution", {}).get("Statistics", {}) if response else {}
            return {
                "bytes_scanned": stats.get("DataScannedInBytes", 0) or 0,
                "engine_ms": stats.get("EngineExecutionTimeInMillis", 0)
                or stats.get("TotalExecutionTimeInMillis", 0)
                or 0,
            }
        except Exception as e:
            logger.debug(f"Athena stats fetch failed for {query_id}: {e}")
            return {}

    def check_connection(self) -> Dict:
        """Check database connectivity with a lightweight query."""
        start_time = time.time()
        try:
            conn = self.get_connection()
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
            cursor.fetchone()
            cursor.close()
            conn.close()
            elapsed_ms = (time.time() - start_time) * 1000
            return {"status": "healthy", "latency_ms": round(elapsed_ms, 2)}
        except Exception as e:
            elapsed_ms = (time.time() - start_time) * 1000
            logger.error(f"Health check failed after {elapsed_ms:.0f}ms: {str(e)}")
            return {"status": "unhealthy", "error": str(e), "latency_ms": round(elapsed_ms, 2)}

    # --- helper: builds a WHERE clause + params from common filters ---

    def _build_filter_clause(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
        status: Optional[str] = None,
        allow_unbounded: bool = False,
    ) -> tuple[str, Dict]:
        clauses = ["1=1"]
        params: Dict[str, object] = {}

        # Enforce time bounds unless explicitly unbounded
        if not allow_unbounded:
            now = datetime.now()
            if not start_date and not end_date:
                start_date = (now - timedelta(days=self.DEFAULT_LOOKBACK_DAYS)).strftime("%Y-%m-%d")
                end_date = (now + timedelta(days=1)).strftime("%Y-%m-%d")
            elif start_date and end_date:
                sd = datetime.strptime(start_date[:10], "%Y-%m-%d")
                ed = datetime.strptime(end_date[:10], "%Y-%m-%d")
                if (ed - sd).days > self.MAX_RANGE_DAYS:
                    start_date = (ed - timedelta(days=self.MAX_RANGE_DAYS)).strftime("%Y-%m-%d")
                end_date = (ed + timedelta(days=1)).strftime("%Y-%m-%d")
            elif not start_date:
                ed = datetime.strptime(end_date[:10], "%Y-%m-%d")
                start_date = (ed - timedelta(days=self.MAX_RANGE_DAYS)).strftime("%Y-%m-%d")
                end_date = (ed + timedelta(days=1)).strftime("%Y-%m-%d")
            else:
                end_date = (now + timedelta(days=1)).strftime("%Y-%m-%d")

        if start_date:
            clauses.append("creation_datetime >= CAST(%(start_date)s AS timestamp)")
            params["start_date"] = start_date
            # Partition pruning: datehour format is yyyy/MM/dd/HH.
            # Filtering on the partition key lets Athena skip files outside the range.
            params["datehour_start"] = start_date.replace("-", "/") + "/00"
            clauses.append("datehour >= %(datehour_start)s")
        if end_date:
            clauses.append("creation_datetime < CAST(%(end_date)s AS timestamp)")
            params["end_date"] = end_date
            # end_date is already +1 day, so /00 of that day is the correct upper bound.
            params["datehour_end"] = end_date.replace("-", "/") + "/00"
            clauses.append("datehour < %(datehour_end)s")

        if practitioner:
            clauses.append("user_id = %(practitioner)s")
            params["practitioner"] = practitioner
        if program:
            clauses.append("app = %(program)s")
            params["program"] = program
        if location:
            clauses.append("tenant_id = %(location)s")
            params["location"] = location
        if status:
            clauses.append("status = %(status)s")
            params["status"] = status
        return " AND ".join(clauses), params

    def _resolve_filter_dates(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> tuple:
        """Return resolved (start_date, end_date) strings after applying defaults.

        Mirrors the date logic in _build_filter_clause but returns the
        actual date strings for use in Python-side computations (midpoint, etc).
        """
        now = datetime.now()
        if not start_date and not end_date:
            start_date = (now - timedelta(days=self.DEFAULT_LOOKBACK_DAYS)).strftime("%Y-%m-%d")
            end_date = (now + timedelta(days=1)).strftime("%Y-%m-%d")
        elif start_date and end_date:
            sd = datetime.strptime(start_date[:10], "%Y-%m-%d")
            ed = datetime.strptime(end_date[:10], "%Y-%m-%d")
            if (ed - sd).days > self.MAX_RANGE_DAYS:
                start_date = (ed - timedelta(days=self.MAX_RANGE_DAYS)).strftime("%Y-%m-%d")
            end_date = (ed + timedelta(days=1)).strftime("%Y-%m-%d")
        elif not start_date:
            ed = datetime.strptime(end_date[:10], "%Y-%m-%d")
            start_date = (ed - timedelta(days=self.MAX_RANGE_DAYS)).strftime("%Y-%m-%d")
            end_date = (ed + timedelta(days=1)).strftime("%Y-%m-%d")
        else:
            end_date = (now + timedelta(days=1)).strftime("%Y-%m-%d")
        return start_date, end_date

    # ------------------------------------------------------------------
    # Aggregation queries (run in Athena, not in Python)
    # ------------------------------------------------------------------

    def get_metrics_summary(
        self,
        start_date: str,
        end_date: str,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
    ) -> Dict:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )

        # Updated to match actual event_name and status values from Athena audit trail
        # event_name: 'Session Created', 'Session Transcribed', 'Session Audio Converted.', 'Session Updated'
        # status: 'QUEUED', 'IN_PROGRESS', 'FINALIZED'
        query = f"""
            SELECT
                COUNT(DISTINCT tenant_id)   AS total_hospitals,
                COUNT(DISTINCT user_id)     AS total_active_users,
                COUNT(*)                    AS total_logged_events,
                COUNT(CASE WHEN event_name = 'Session Transcribed' THEN 1 END) AS total_transcriptions,
                COUNT(CASE WHEN event_name = 'Session Created' AND status = 'QUEUED' THEN 1 END) AS sessions_queued,
                COUNT(CASE WHEN event_name = 'Session Created' THEN 1 END) AS sessions_created,
                COUNT(CASE WHEN status = 'IN_PROGRESS' THEN 1 END) AS sessions_in_progress,
                COUNT(DISTINCT care_record_id) AS unique_care_records,
                COUNT(DISTINCT session_id)  AS total_scribe_sessions,
                ROUND(AVG(CASE WHEN audio_duration IS NOT NULL AND audio_duration != ''
                    THEN CAST(audio_duration AS DOUBLE) / 60.0 END), 1) AS avg_audio_duration,
                ROUND(SUM(CASE WHEN audio_duration IS NOT NULL AND audio_duration != ''
                    THEN CAST(audio_duration AS DOUBLE) / 60.0 END), 1) AS total_audio_processed,
                ROUND(AVG(CASE WHEN similarity IS NOT NULL
                    THEN CAST(similarity AS DOUBLE) END) * 100, 1) AS avg_transcript_similarity,
                COUNT(CASE WHEN status = 'FINALIZED' THEN 1 END) AS finalized_count,
                COUNT(CASE WHEN edited_summary_uri IS NOT NULL THEN 1 END) AS edited_sessions,
                COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS completion_success_count,
                COUNT(CASE WHEN LOWER(COALESCE(status_reason, '')) LIKE '%%error%%' OR LOWER(COALESCE(status_reason, '')) LIKE '%%fail%%' THEN 1 END) AS total_system_errors,
                -- Session completion rate (finalized / created)
                ROUND(
                    CAST(COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS DOUBLE) /
                    NULLIF(COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN session_id END), 0) * 100
                , 1) AS session_completion_rate,
                -- Error rate percentage
                ROUND(
                    CAST(COUNT(CASE WHEN LOWER(COALESCE(status_reason, '')) LIKE '%%error%%' OR LOWER(COALESCE(status_reason, '')) LIKE '%%fail%%' THEN 1 END) AS DOUBLE) /
                    NULLIF(COUNT(*), 0) * 100
                , 2) AS error_rate_percent,
                -- All-time metric: intentionally unfiltered
                (SELECT COUNT(DISTINCT user_id)
                 FROM {self._fqtn}
                 WHERE user_id IS NOT NULL) AS total_users_all_time,
                -- weekly_unique_users: same as total_active_users in selected period
                COUNT(DISTINCT user_id) AS weekly_unique_users,
                -- New users in selected period: first-ever activity within filter range
                (SELECT COUNT(*) FROM (
                    SELECT user_id
                    FROM {self._fqtn}
                    WHERE user_id IS NOT NULL
                    GROUP BY user_id
                    HAVING MIN(creation_datetime) >= CAST(%(start_date)s AS timestamp)
                       AND MIN(creation_datetime) < CAST(%(end_date)s AS timestamp)
                )) AS new_users_this_week,
                0 AS last_week_unique_users
            FROM {self._fqtn}
            WHERE {where}
        """
        results = self._execute_query(query, params)
        return results[0] if results else {}

    def get_top_users(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 8,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
        params["lim"] = limit
        query = f"""
            SELECT
                user_id,
                COUNT(*) AS visit_count,
                COUNT(DISTINCT session_id) AS session_count,
                COALESCE(ROUND(SUM(CAST(audio_duration AS DOUBLE)) / 60.0, 1), 0) AS total_time_minutes,
                MAX(tenant_id) AS tenant_id
            FROM {self._fqtn}
            WHERE {where} AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY session_count DESC
            LIMIT %(lim)s
        """
        return self._execute_query(query, params)

    def get_top_tenants(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        limit: int = 10,
    ) -> List[Dict]:
        """Get top tenants by total scribe sessions and audio time."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
        )
        params["lim"] = limit
        query = f"""
            SELECT
                tenant_id,
                COUNT(DISTINCT session_id) AS total_scribes,
                ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_time_minutes
            FROM {self._fqtn}
            WHERE {where} AND tenant_id IS NOT NULL
              AND {TENANT_EXCLUSION_SQL}
            GROUP BY tenant_id
            ORDER BY total_scribes DESC
            LIMIT %(lim)s
        """
        return self._execute_query(query, params)

    def get_weekly_new_users(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> List[Dict]:
        """Get count of new users per week-of-month for the latest month in the range.

        Uses DAY(first_seen) to compute week-of-month (1-based) and clips
        at CURRENT_TIMESTAMP to avoid future-date leakage.
        """
        _, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
        )
        # month_start = first day of the last month in range (end_date is exclusive, -1 day gives the real last day)
        query = f"""
            WITH first_activity AS (
                SELECT user_id, MIN(creation_datetime) AS first_seen
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL
                GROUP BY user_id
            ),
            month_start AS (
                SELECT DATE_TRUNC('month', CAST(%(end_date)s AS timestamp) - INTERVAL '1' DAY) AS val
            )
            SELECT
                CAST(CEIL(DAY(first_seen) / 7.0) AS INTEGER) AS week_number,
                COUNT(*) AS new_users
            FROM first_activity, month_start ms
            WHERE first_seen >= ms.val
              AND first_seen < LEAST(CAST(%(end_date)s AS timestamp), CURRENT_TIMESTAMP)
            GROUP BY CAST(CEIL(DAY(first_seen) / 7.0) AS INTEGER)
            ORDER BY week_number ASC
        """
        return self._execute_query(query, params)

    def get_monthly_event_counts(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
        query = f"""
            SELECT
                DATE_FORMAT(creation_datetime, '%%Y-%%m') AS month_key,
                SUM(CASE WHEN event_name = 'Session Created' THEN 1 ELSE 0 END) AS created_count,
                SUM(CASE WHEN event_name IN ('Session Transcribed', 'Session Audio Converted.', 'Session Audio Converted') THEN 1 ELSE 0 END) AS processed_count,
                SUM(CASE WHEN event_name = 'Session Updated' THEN 1 ELSE 0 END) AS updated_count
            FROM {self._fqtn}
            WHERE {where} AND creation_datetime IS NOT NULL
            GROUP BY DATE_FORMAT(creation_datetime, '%%Y-%%m')
            ORDER BY month_key DESC
            LIMIT 12
        """
        return self._execute_query(query, params)

    # ------------------------------------------------------------------
    # Consolidated page-level queries (single Athena round-trip per page)
    # ------------------------------------------------------------------

    def get_overview_consolidated(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
        top_tenants_limit: int = 10,
    ) -> Dict:
        """Single Athena query for the entire Overview page.

        Consolidates: get_metrics_summary, get_peak_hours, get_peak_days,
        get_audio_distribution, get_user_retention, get_top_tenants, get_weekly_new_users.
        """
        where_filtered, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )

        # Compute midpoint for half-range user retention
        resolved_start, resolved_end = self._resolve_filter_dates(start_date, end_date)
        sd = datetime.strptime(resolved_start[:10], "%Y-%m-%d")
        ed = datetime.strptime(resolved_end[:10], "%Y-%m-%d")
        midpoint = sd + (ed - sd) / 2
        params["range_midpoint"] = midpoint.strftime("%Y-%m-%d")

        # Compute previous period start for tenant retention (equal-length lookback)
        range_days = (ed - sd).days
        prev_start = sd - timedelta(days=range_days)
        params["prev_period_start"] = prev_start.strftime("%Y-%m-%d")

        params["top_tenants_limit"] = top_tenants_limit

        query = f"""
            WITH
            -- Base: user-selected date range + all filters
            base_filtered AS (
                SELECT
                    tenant_id, user_id, session_id, event_name, status,
                    care_record_id, audio_duration, similarity,
                    edited_summary_uri, status_reason, creation_datetime
                FROM {self._fqtn}
                WHERE {where_filtered}
            ),

            -- Metrics summary (scalar, 1 row)
            metrics_summary AS (
                SELECT
                    COUNT(DISTINCT tenant_id) AS total_hospitals,
                    COUNT(DISTINCT user_id) AS total_active_users,
                    COUNT(*) AS total_logged_events,
                    COUNT(CASE WHEN event_name = 'Session Transcribed' THEN 1 END) AS total_transcriptions,
                    COUNT(CASE WHEN event_name = 'Session Created' AND status = 'QUEUED' THEN 1 END) AS sessions_queued,
                    COUNT(CASE WHEN event_name = 'Session Created' THEN 1 END) AS sessions_created,
                    COUNT(CASE WHEN status = 'IN_PROGRESS' THEN 1 END) AS sessions_in_progress,
                    COUNT(DISTINCT care_record_id) AS unique_care_records,
                    COUNT(DISTINCT session_id) AS total_scribe_sessions,
                    ROUND(AVG(CASE WHEN audio_duration IS NOT NULL AND audio_duration != ''
                        THEN CAST(audio_duration AS DOUBLE) / 60.0 END), 1) AS avg_audio_duration,
                    ROUND(SUM(CASE WHEN audio_duration IS NOT NULL AND audio_duration != ''
                        THEN CAST(audio_duration AS DOUBLE) / 60.0 END), 1) AS total_audio_processed,
                    ROUND(AVG(CASE WHEN similarity IS NOT NULL
                        THEN CAST(similarity AS DOUBLE) END) * 100, 1) AS avg_transcript_similarity,
                    COUNT(CASE WHEN status = 'FINALIZED' THEN 1 END) AS finalized_count,
                    COUNT(CASE WHEN edited_summary_uri IS NOT NULL THEN 1 END) AS edited_sessions,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS completion_success_count,
                    COUNT(CASE WHEN LOWER(COALESCE(status_reason, '')) LIKE '%%error%%'
                        OR LOWER(COALESCE(status_reason, '')) LIKE '%%fail%%' THEN 1 END) AS total_system_errors,
                    ROUND(
                        CAST(COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS DOUBLE) /
                        NULLIF(COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN session_id END), 0) * 100
                    , 1) AS session_completion_rate,
                    ROUND(
                        CAST(COUNT(CASE WHEN LOWER(COALESCE(status_reason, '')) LIKE '%%error%%'
                            OR LOWER(COALESCE(status_reason, '')) LIKE '%%fail%%' THEN 1 END) AS DOUBLE) /
                        NULLIF(COUNT(*), 0) * 100
                    , 2) AS error_rate_percent
                FROM base_filtered
            ),

            -- New users in selected period: users whose first-ever activity falls within filter range
            new_users_in_period AS (
                SELECT COUNT(*) AS val FROM (
                    SELECT user_id
                    FROM {self._fqtn}
                    WHERE user_id IS NOT NULL
                    GROUP BY user_id
                    HAVING MIN(creation_datetime) >= CAST(%(start_date)s AS timestamp)
                       AND MIN(creation_datetime) < CAST(%(end_date)s AS timestamp)
                )
            ),
            -- New tenants in selected period: tenants whose first-ever activity falls within filter range
            new_tenants_in_period AS (
                SELECT COUNT(*) AS val FROM (
                    SELECT tenant_id
                    FROM {self._fqtn}
                    WHERE tenant_id IS NOT NULL
                      AND {TENANT_EXCLUSION_SQL}
                    GROUP BY tenant_id
                    HAVING MIN(creation_datetime) >= CAST(%(start_date)s AS timestamp)
                       AND MIN(creation_datetime) < CAST(%(end_date)s AS timestamp)
                )
            ),

            -- Retention: users active in first half vs second half of filter range
            first_half_users AS (
                SELECT DISTINCT user_id
                FROM base_filtered
                WHERE user_id IS NOT NULL
                  AND creation_datetime < CAST(%(range_midpoint)s AS timestamp)
            ),
            second_half_users AS (
                SELECT DISTINCT user_id
                FROM base_filtered
                WHERE user_id IS NOT NULL
                  AND creation_datetime >= CAST(%(range_midpoint)s AS timestamp)
            ),
            retention AS (
                SELECT
                    (SELECT COUNT(*) FROM second_half_users) AS users_this_week,
                    (SELECT COUNT(*) FROM first_half_users) AS users_last_week,
                    COUNT(*) AS retained_users
                FROM first_half_users fh
                INNER JOIN second_half_users sh ON fh.user_id = sh.user_id
            ),

            -- Tenant retention: tenants active in both current and previous equal-length period
            tenant_retention_prev AS (
                SELECT DISTINCT tenant_id
                FROM {self._fqtn}
                WHERE creation_datetime >= CAST(%(prev_period_start)s AS timestamp)
                  AND creation_datetime < CAST(%(start_date)s AS timestamp)
                  AND tenant_id IS NOT NULL
                  AND {TENANT_EXCLUSION_SQL}
            ),
            tenant_retention_curr AS (
                SELECT DISTINCT tenant_id
                FROM base_filtered
                WHERE tenant_id IS NOT NULL
            ),
            tenant_retention AS (
                SELECT
                    (SELECT COUNT(*) FROM tenant_retention_prev) AS previous_active_tenants,
                    (SELECT COUNT(*) FROM tenant_retention_curr) AS current_active_tenants,
                    COUNT(*) AS retained_tenants
                FROM tenant_retention_prev tp
                INNER JOIN tenant_retention_curr tc ON tp.tenant_id = tc.tenant_id
            ),

            -- Peak hours (multi-row -> JSON, uses filtered base)
            peak_hours_rows AS (
                SELECT
                    HOUR(creation_datetime) AS hour_of_day,
                    COUNT(*) AS event_count,
                    COUNT(DISTINCT user_id) AS unique_users,
                    COUNT(DISTINCT session_id) AS unique_sessions
                FROM base_filtered
                GROUP BY HOUR(creation_datetime)
            ),
            peak_hours_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(hour_of_day, event_count, unique_users, unique_sessions)
                        AS ROW(hour_of_day INTEGER, event_count BIGINT, unique_users BIGINT, unique_sessions BIGINT))
                        AS JSON)
                    ORDER BY hour_of_day
                ) AS JSON) AS val
                FROM peak_hours_rows
            ),

            -- Peak days (multi-row -> JSON, uses filtered base)
            peak_days_rows AS (
                SELECT
                    DAY_OF_WEEK(creation_datetime) AS day_of_week,
                    COUNT(*) AS event_count,
                    COUNT(DISTINCT user_id) AS unique_users,
                    COUNT(DISTINCT session_id) AS unique_sessions
                FROM base_filtered
                GROUP BY DAY_OF_WEEK(creation_datetime)
            ),
            peak_days_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(day_of_week, event_count, unique_users, unique_sessions)
                        AS ROW(day_of_week INTEGER, event_count BIGINT, unique_users BIGINT, unique_sessions BIGINT))
                        AS JSON)
                    ORDER BY day_of_week
                ) AS JSON) AS val
                FROM peak_days_rows
            ),

            -- Audio distribution (multi-row -> JSON, uses filtered base)
            audio_dist_rows AS (
                SELECT
                    CASE
                        WHEN CAST(audio_duration AS DOUBLE) < 60 THEN '< 1 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 300 THEN '1-5 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 600 THEN '5-10 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 1800 THEN '10-30 min'
                        ELSE '> 30 min'
                    END AS duration_bucket,
                    COUNT(*) AS session_count,
                    ROUND(AVG(CAST(audio_duration AS DOUBLE)) / 60, 1) AS avg_minutes,
                    MIN(CAST(audio_duration AS DOUBLE)) AS sort_key
                FROM base_filtered
                WHERE audio_duration IS NOT NULL AND audio_duration != ''
                GROUP BY
                    CASE
                        WHEN CAST(audio_duration AS DOUBLE) < 60 THEN '< 1 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 300 THEN '1-5 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 600 THEN '5-10 min'
                        WHEN CAST(audio_duration AS DOUBLE) < 1800 THEN '10-30 min'
                        ELSE '> 30 min'
                    END
            ),
            audio_dist_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(duration_bucket, session_count, avg_minutes)
                        AS ROW(duration_bucket VARCHAR, session_count BIGINT, avg_minutes DOUBLE))
                        AS JSON)
                    ORDER BY sort_key
                ) AS JSON) AS val
                FROM audio_dist_rows
            ),

            -- Top tenants (multi-row -> JSON, uses base_filtered date range)
            top_tenants_rows AS (
                SELECT
                    tenant_id,
                    COUNT(DISTINCT session_id) AS total_scribes,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_time_minutes
                FROM base_filtered
                WHERE tenant_id IS NOT NULL
                  AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
                GROUP BY tenant_id
                ORDER BY total_scribes DESC
                LIMIT %(top_tenants_limit)s
            ),
            top_tenants_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(tenant_id, total_scribes, total_time_minutes)
                        AS ROW(tenant_id VARCHAR, total_scribes BIGINT, total_time_minutes DOUBLE))
                        AS JSON)
                    ORDER BY total_scribes DESC
                ) AS JSON) AS val
                FROM top_tenants_rows
            ),

            -- Weekly new users: week-of-month for the latest month, clipped at now
            first_activity AS (
                SELECT user_id, MIN(creation_datetime) AS first_seen
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL
                GROUP BY user_id
            ),
            latest_month_start AS (
                SELECT DATE_TRUNC('month', CAST(%(end_date)s AS timestamp) - INTERVAL '1' DAY) AS val
            ),
            weekly_new_users_rows AS (
                SELECT
                    CAST(CEIL(DAY(first_seen) / 7.0) AS INTEGER) AS week_number,
                    COUNT(*) AS new_users
                FROM first_activity, latest_month_start lms
                WHERE first_seen >= lms.val
                  AND first_seen < LEAST(CAST(%(end_date)s AS timestamp), CURRENT_TIMESTAMP)
                GROUP BY CAST(CEIL(DAY(first_seen) / 7.0) AS INTEGER)
            ),
            weekly_new_users_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(week_number, new_users)
                        AS ROW(week_number INTEGER, new_users BIGINT))
                        AS JSON)
                    ORDER BY week_number
                ) AS JSON) AS val
                FROM weekly_new_users_rows
            )

            -- Final: single row with all results
            SELECT
                ms.total_hospitals, ms.total_active_users, ms.total_logged_events,
                ms.total_transcriptions, ms.sessions_queued, ms.sessions_created,
                ms.sessions_in_progress, ms.unique_care_records, ms.total_scribe_sessions,
                ms.avg_audio_duration, ms.total_audio_processed, ms.avg_transcript_similarity,
                ms.finalized_count, ms.edited_sessions, ms.completion_success_count,
                ms.total_system_errors, ms.session_completion_rate, ms.error_rate_percent,
                ms.total_active_users AS weekly_unique_users,
                nup.val AS new_users_this_week,
                ntp.val AS new_tenants_this_period,
                0 AS last_week_unique_users,
                ret.users_this_week, ret.users_last_week, ret.retained_users,
                tr.previous_active_tenants, tr.current_active_tenants, tr.retained_tenants,
                json_format(ph.val) AS peak_hours_json,
                json_format(pd.val) AS peak_days_json,
                json_format(ad.val) AS audio_dist_json,
                json_format(tt.val) AS top_tenants_json,
                json_format(wnu.val) AS weekly_new_users_json
            FROM (SELECT 1 AS dummy) d
            LEFT JOIN metrics_summary ms ON TRUE
            LEFT JOIN new_users_in_period nup ON TRUE
            LEFT JOIN new_tenants_in_period ntp ON TRUE
            LEFT JOIN retention ret ON TRUE
            LEFT JOIN tenant_retention tr ON TRUE
            LEFT JOIN peak_hours_json ph ON TRUE
            LEFT JOIN peak_days_json pd ON TRUE
            LEFT JOIN audio_dist_json ad ON TRUE
            LEFT JOIN top_tenants_json tt ON TRUE
            LEFT JOIN weekly_new_users_json wnu ON TRUE
        """

        results = self._execute_query(query, params)
        row = results[0] if results else {}

        # Compute user retention_rate in Python (first half vs second half of filter range)
        users_last_week = row.get("users_last_week") or 0
        retained_users = row.get("retained_users") or 0
        retention_rate = round((retained_users / users_last_week * 100), 1) if users_last_week > 0 else 0

        # Compute tenant retention rate in Python (current vs previous equal-length period)
        prev_active_tenants = row.get("previous_active_tenants") or 0
        curr_active_tenants = row.get("current_active_tenants") or 0
        retained_tenants = row.get("retained_tenants") or 0
        tenant_retention_rate = round((retained_tenants / prev_active_tenants * 100), 1) if prev_active_tenants > 0 else 0

        return {
            "summary": {
                "total_hospitals": row.get("total_hospitals") or 0,
                "total_active_users": row.get("total_active_users") or 0,
                "total_logged_events": row.get("total_logged_events") or 0,
                "total_transcriptions": row.get("total_transcriptions") or 0,
                "sessions_queued": row.get("sessions_queued") or 0,
                "sessions_created": row.get("sessions_created") or 0,
                "sessions_in_progress": row.get("sessions_in_progress") or 0,
                "unique_care_records": row.get("unique_care_records") or 0,
                "total_scribe_sessions": row.get("total_scribe_sessions") or 0,
                "avg_audio_duration": row.get("avg_audio_duration") or 0,
                "total_audio_processed": row.get("total_audio_processed") or 0,
                "avg_transcript_similarity": row.get("avg_transcript_similarity") or 0,
                "finalized_count": row.get("finalized_count") or 0,
                "edited_sessions": row.get("edited_sessions") or 0,
                "completion_success_count": row.get("completion_success_count") or 0,
                "total_system_errors": row.get("total_system_errors") or 0,
                "session_completion_rate": row.get("session_completion_rate") or 0,
                "error_rate_percent": row.get("error_rate_percent") or 0,
                "total_users_all_time": row.get("total_users_all_time") or 0,
                "total_tenants_all_time": row.get("total_tenants_all_time") or 0,
                "weekly_unique_users": row.get("weekly_unique_users") or 0,
                "new_users_this_week": row.get("new_users_this_week") or 0,
                "new_tenants_this_period": row.get("new_tenants_this_period") or 0,
                "last_week_unique_users": row.get("last_week_unique_users") or 0,
            },
            "retention": {
                "users_this_week": row.get("users_this_week") or 0,
                "users_last_week": users_last_week,
                "retained_users": retained_users,
                "retention_rate": retention_rate,
            },
            "tenant_retention": {
                "previous_active_tenants_count": prev_active_tenants,
                "current_active_tenants_count": curr_active_tenants,
                "retained_tenants_count": retained_tenants,
                "retention_rate_percent": tenant_retention_rate,
            },
            "peak_hours": self._parse_json_column(row.get("peak_hours_json")),
            "peak_days": self._parse_json_column(row.get("peak_days_json")),
            "audio_dist": self._parse_json_column(row.get("audio_dist_json")),
            "top_tenants": self._parse_json_column(row.get("top_tenants_json")),
            "weekly_new_users": self._parse_json_column(row.get("weekly_new_users_json")),
        }

    def get_alltime_metrics(self) -> dict:
        """Full-table scan returning global all-time user and tenant counts.
        Intentionally unfiltered — results are stable across a day.
        Route handlers cache this at TTL_ALLTIME (86400 s) to avoid repeated full-table scans."""
        query = f"""
            SELECT
                approx_distinct(user_id) AS total_users_all_time,
                COUNT(DISTINCT CASE
                    WHEN tenant_id IS NOT NULL
                      AND {TENANT_EXCLUSION_SQL}
                    THEN tenant_id END) AS total_tenants_all_time
            FROM {self._fqtn}
            WHERE user_id IS NOT NULL OR tenant_id IS NOT NULL
        """
        results = self._execute_query(query, {})
        return results[0] if results else {}

    def get_adoption_consolidated(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
    ) -> Dict:
        """Single Athena query for the entire Adoption page.

        Consolidates: get_activation_rate, get_activation_trend, get_note_edit_rate,
        get_session_funnel, get_tenant_adoption_readiness.
        """
        where_filtered, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )

        # Location-only clause (for activation rate, tenant readiness)
        loc_clauses = ["1=1"]
        if location:
            loc_clauses.append("tenant_id = %(location)s")
        loc_where = " AND ".join(loc_clauses)

        # User-level location filter (for user_id queries)
        user_loc_clauses = ["1=1"]
        if location:
            user_loc_clauses.append("tenant_id = %(location)s")
        user_loc_where = " AND ".join(user_loc_clauses)

        query = f"""
            WITH
            -- Base: user-selected date range + all filters (for edit_rate, session_funnel)
            base_filtered AS (
                SELECT
                    user_id, session_id, event_name, status,
                    edited_summary_uri, creation_datetime
                FROM {self._fqtn}
                WHERE {where_filtered}
            ),

            -- FIXED-WINDOW: Activation Rate current ISO week
            activation_cw AS (
                SELECT
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM {self._fqtn}
                WHERE {user_loc_where}
                  AND user_id IS NOT NULL
                  AND date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE)
            ),

            -- FIXED-WINDOW: Activation Rate previous ISO week
            activation_pw AS (
                SELECT
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM {self._fqtn}
                WHERE {user_loc_where}
                  AND user_id IS NOT NULL
                  AND date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE - INTERVAL '7' DAY)
            ),

            -- Activation Trend (multi-row -> JSON, uses filter range)
            activation_trend_rows AS (
                SELECT
                    date_trunc('week', creation_datetime) AS week_start,
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM base_filtered
                WHERE user_id IS NOT NULL
                GROUP BY date_trunc('week', creation_datetime)
            ),
            activation_trend_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(
                        DATE_FORMAT(week_start, '%%Y-%%m-%%d'),
                        users_started,
                        users_finalized,
                        ROUND(CAST(users_finalized AS DOUBLE) / NULLIF(users_started, 0) * 100, 1)
                    ) AS ROW(week VARCHAR, users_started BIGINT, users_finalized BIGINT, activation_rate DOUBLE))
                    AS JSON)
                    ORDER BY week_start ASC
                ) AS JSON) AS val
                FROM activation_trend_rows
            ),

            -- Note Edit Rate (scalar)
            edit_rate AS (
                SELECT
                    COUNT(CASE WHEN status = 'FINALIZED' THEN 1 END) AS finalized_count,
                    COUNT(CASE WHEN edited_summary_uri IS NOT NULL THEN 1 END) AS edited_count
                FROM base_filtered
            ),

            -- Session Funnel (scalar)
            session_funnel AS (
                SELECT
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN session_id END) AS sessions_created,
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Transcribed' THEN session_id END) AS sessions_transcribed,
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Updated' THEN session_id END) AS sessions_updated,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS sessions_finalized
                FROM base_filtered
            ),

            -- FIXED-WINDOW: Tenant Readiness (current week + 14-day lookback)
            tenant_readiness_rows AS (
                SELECT
                    tenant_id,
                    COUNT(DISTINCT CASE
                        WHEN date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE)
                        THEN user_id END) AS active_users_this_week,
                    COUNT(DISTINCT CASE
                        WHEN status = 'FINALIZED'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN session_id END) AS finalized_14d,
                    COUNT(DISTINCT CASE
                        WHEN event_name = 'Session Created'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN user_id END) AS users_started_14d,
                    COUNT(DISTINCT CASE
                        WHEN status = 'FINALIZED'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN user_id END) AS users_finalized_14d,
                    MIN(creation_datetime) AS first_event_ever
                FROM {self._fqtn}
                WHERE tenant_id IS NOT NULL
                  AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
                  AND {loc_where}
                GROUP BY tenant_id
            ),
            tenant_readiness_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(
                        tenant_id,
                        active_users_this_week,
                        finalized_14d,
                        users_started_14d,
                        users_finalized_14d,
                        ROUND(CAST(users_finalized_14d AS DOUBLE) / NULLIF(users_started_14d, 0) * 100, 1),
                        CAST(first_event_ever AS VARCHAR)
                    ) AS ROW(
                        tenant_id VARCHAR, active_users_this_week BIGINT, finalized_14d BIGINT,
                        users_started_14d BIGINT, users_finalized_14d BIGINT, activation_rate DOUBLE,
                        first_event_ever VARCHAR
                    )) AS JSON)
                    ORDER BY active_users_this_week DESC, finalized_14d DESC
                ) AS JSON) AS val
                FROM tenant_readiness_rows
            )

            -- Final: single row
            SELECT
                acw.users_started AS current_started,
                acw.users_finalized AS current_finalized,
                apw.users_started AS prev_started,
                apw.users_finalized AS prev_finalized,
                json_format(atj.val) AS activation_trend_json,
                er.finalized_count AS edit_finalized_count,
                er.edited_count,
                sf.sessions_created,
                sf.sessions_transcribed,
                sf.sessions_updated,
                sf.sessions_finalized,
                json_format(trj.val) AS tenant_readiness_json
            FROM (SELECT 1 AS dummy) d
            LEFT JOIN activation_cw acw ON TRUE
            LEFT JOIN activation_pw apw ON TRUE
            LEFT JOIN activation_trend_json atj ON TRUE
            LEFT JOIN edit_rate er ON TRUE
            LEFT JOIN session_funnel sf ON TRUE
            LEFT JOIN tenant_readiness_json trj ON TRUE
        """

        results = self._execute_query(query, params)
        row = results[0] if results else {}

        # Compute activation rate + WoW delta (same as get_activation_rate)
        cur_started = row.get("current_started") or 0
        cur_finalized = row.get("current_finalized") or 0
        prev_started = row.get("prev_started") or 0
        prev_finalized = row.get("prev_finalized") or 0
        cur_rate = round((cur_finalized / cur_started * 100), 1) if cur_started > 0 else 0
        prev_rate = round((prev_finalized / prev_started * 100), 1) if prev_started > 0 else 0
        change = round(cur_rate - prev_rate, 1)
        trend = "up" if change > 0 else ("down" if change < 0 else "neutral")

        # Compute edit rate (same as get_note_edit_rate)
        edit_finalized = row.get("edit_finalized_count") or 0
        edited = row.get("edited_count") or 0
        edit_rate = round((edited / edit_finalized * 100), 1) if edit_finalized > 0 else 0

        # Compute funnel rates (same as get_session_funnel)
        created = row.get("sessions_created") or 0
        transcription_rate = round((row.get("sessions_transcribed") or 0) / created * 100, 1) if created > 0 else 0
        completion_rate = round((row.get("sessions_finalized") or 0) / created * 100, 1) if created > 0 else 0

        return {
            "activation_rate": {
                "activation_rate": cur_rate,
                "users_started": cur_started,
                "users_finalized": cur_finalized,
                "change": change,
                "trend": trend,
                "time_scope": "current_week",
            },
            "activation_trend": self._parse_json_column(row.get("activation_trend_json")),
            "edit_rate": {
                "edit_rate": edit_rate,
                "edited_count": edited,
                "finalized_count": edit_finalized,
            },
            "session_funnel": {
                "sessions_created": created,
                "sessions_transcribed": row.get("sessions_transcribed") or 0,
                "sessions_updated": row.get("sessions_updated") or 0,
                "sessions_finalized": row.get("sessions_finalized") or 0,
                "transcription_rate": transcription_rate,
                "completion_rate": completion_rate,
            },
            "tenant_readiness": self._parse_json_column(row.get("tenant_readiness_json")),
            "tenant_readiness_time_scope": "current_week_and_14d",
        }

    def get_reports_consolidated(
        self,
        report_type: str,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """Single Athena query for the Reports page.

        Consolidates: get_report_metrics (3 queries), get_weekly_tenant_summary,
        get_weekly_user_trends.
        """
        where_filtered, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )

        # Location-only clause
        loc_clauses = ["1=1"]
        if location:
            loc_clauses.append("tenant_id = %(location)s")
        loc_where = " AND ".join(loc_clauses)

        # Tenant exclusions (only when no specific location)
        exclusions = f"\n              AND {TENANT_EXCLUSION_SQL}" if not location else ""

        query = f"""
            WITH
            -- Base: Session Transcribed within filter range
            base_filtered_reports AS (
                SELECT
                    user_id, session_id, app, audio_duration
                FROM {self._fqtn}
                WHERE event_name = 'Session Transcribed'
                  AND {where_filtered}
                  AND user_id IS NOT NULL
            ),

            -- Weekly metrics (scalar)
            weekly_metrics AS (
                SELECT
                    COUNT(DISTINCT user_id) AS weekly_active_users,
                    COUNT(DISTINCT session_id) AS total_sessions,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_audio_minutes
                FROM base_filtered_reports
            ),

            -- All-time unique users (scalar)
            alltime_users AS (
                SELECT COUNT(DISTINCT user_id) AS all_time_unique_users
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL AND {loc_where}
            ),

            -- App breakdown top 3 (multi-row -> JSON)
            app_breakdown_rows AS (
                SELECT
                    COALESCE(app, 'Unknown') AS app_name,
                    COUNT(*) AS session_count
                FROM base_filtered_reports
                WHERE app IS NOT NULL
                GROUP BY COALESCE(app, 'Unknown')
                ORDER BY session_count DESC
                LIMIT 3
            ),
            app_breakdown_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(app_name, session_count)
                        AS ROW(app_name VARCHAR, session_count BIGINT))
                        AS JSON)
                    ORDER BY session_count DESC
                ) AS JSON) AS val
                FROM app_breakdown_rows
            ),

            -- Weekly tenant summary (multi-row -> JSON)
            tenant_summary_rows AS (
                SELECT
                    tenant_id,
                    COALESCE(app, 'Unknown') AS app,
                    COUNT(DISTINCT user_id) AS weekly_active_users,
                    COUNT(*) AS total_sessions,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_duration_minutes,
                    ROUND(AVG(TRY_CAST(audio_duration AS DOUBLE)) / 60.0, 1) AS avg_duration_minutes
                FROM {self._fqtn}
                WHERE event_name = 'Session Transcribed'
                  AND user_id IS NOT NULL
                  AND {where_filtered}
                  {exclusions}
                GROUP BY tenant_id, COALESCE(app, 'Unknown')
            ),
            tenant_summary_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(tenant_id, app, weekly_active_users, total_sessions, total_duration_minutes, avg_duration_minutes)
                        AS ROW(tenant_id VARCHAR, app VARCHAR, weekly_active_users BIGINT, total_sessions BIGINT,
                               total_duration_minutes DOUBLE, avg_duration_minutes DOUBLE))
                        AS JSON)
                    ORDER BY tenant_id, total_sessions DESC
                ) AS JSON) AS val
                FROM tenant_summary_rows
            ),

            -- App usage trends (multi-row -> JSON, per-app breakdown)
            app_usage_trends_rows AS (
                SELECT
                    COALESCE(app, 'Unknown') AS app,
                    COUNT(DISTINCT user_id) AS weekly_active_users,
                    COUNT(DISTINCT session_id) AS total_sessions,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_duration_minutes
                FROM base_filtered_reports
                GROUP BY COALESCE(app, 'Unknown')
            ),
            app_usage_trends_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(app, weekly_active_users, total_sessions, total_duration_minutes)
                        AS ROW(app VARCHAR, weekly_active_users BIGINT, total_sessions BIGINT, total_duration_minutes DOUBLE))
                        AS JSON)
                    ORDER BY total_sessions DESC
                ) AS JSON) AS val
                FROM app_usage_trends_rows
            ),

            -- Weekly user trends (multi-row -> JSON)
            weekly_trends_rows AS (
                SELECT
                    date_trunc('week', creation_datetime) AS week_start,
                    COUNT(DISTINCT user_id) AS users,
                    COUNT(*) AS total_sessions,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_duration_minutes
                FROM {self._fqtn}
                WHERE event_name = 'Session Transcribed'
                  AND user_id IS NOT NULL
                  AND {where_filtered}
                  {exclusions}
                GROUP BY date_trunc('week', creation_datetime)
            ),
            weekly_trends_json AS (
                SELECT CAST(array_agg(
                    CAST(CAST(ROW(CAST(week_start AS VARCHAR), users, total_sessions, total_duration_minutes)
                        AS ROW(week_start VARCHAR, users BIGINT, total_sessions BIGINT, total_duration_minutes DOUBLE))
                        AS JSON)
                    ORDER BY week_start ASC
                ) AS JSON) AS val
                FROM weekly_trends_rows
            )

            -- Final: single row
            SELECT
                wm.weekly_active_users,
                wm.total_sessions,
                wm.total_audio_minutes,
                au.all_time_unique_users,
                json_format(abj.val) AS app_breakdown_json,
                json_format(tsj.val) AS tenant_summary_json,
                json_format(wtj.val) AS weekly_trends_json,
                json_format(autj.val) AS app_usage_trends_json
            FROM (SELECT 1 AS dummy) d
            LEFT JOIN weekly_metrics wm ON TRUE
            LEFT JOIN alltime_users au ON TRUE
            LEFT JOIN app_breakdown_json abj ON TRUE
            LEFT JOIN tenant_summary_json tsj ON TRUE
            LEFT JOIN weekly_trends_json wtj ON TRUE
            LEFT JOIN app_usage_trends_json autj ON TRUE
        """

        results = self._execute_query(query, params)
        row = results[0] if results else {}

        # Format app usage as comma-separated string (same as get_report_metrics)
        app_breakdown = self._parse_json_column(row.get("app_breakdown_json"))
        app_breakdown_str = ", ".join([
            f"{r.get('app_name', 'Unknown')}: {r.get('session_count', 0)}"
            for r in app_breakdown
        ]) if app_breakdown else "No data"

        report_metrics = {
            "weekly_active_users": int(row.get("weekly_active_users") or 0),
            "all_time_unique_users": int(row.get("all_time_unique_users") or 0),
            "total_sessions": int(row.get("total_sessions") or 0),
            "total_audio_minutes": float(row.get("total_audio_minutes") or 0),
        }

        if report_type == "weekly-usage":
            report_metrics["app_usage_breakdown"] = app_breakdown_str
        else:
            report_metrics["tenant_id"] = location or "All"
            report_metrics["app_usage_summary"] = app_breakdown_str

        return {
            "report_metrics": report_metrics,
            "tenant_summary": self._parse_json_column(row.get("tenant_summary_json")),
            "weekly_trends": self._parse_json_column(row.get("weekly_trends_json")),
            "app_usage_trends": self._parse_json_column(row.get("app_usage_trends_json")),
        }

    def get_sessions_by_app(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        app_filter: Optional[str] = None,
    ) -> List[Dict]:
        """Get BVS sessions grouped by year, week, tenant, and app."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
        )
        app_clause = ""
        if app_filter:
            app_clause = "AND COALESCE(app, 'Unknown') = %(app_filter)s"
            params["app_filter"] = app_filter

        exclusions = """
            AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
        """

        query = f"""
            SELECT
                YEAR(creation_datetime) AS year,
                WEEK(creation_datetime) AS week,
                tenant_id,
                COALESCE(app, 'Unknown') AS app,
                COUNT(DISTINCT session_id) AS total_sessions
            FROM {self._fqtn}
            WHERE event_name = 'Session Transcribed'
              AND {where}
              AND user_id IS NOT NULL
              AND tenant_id IS NOT NULL
              {exclusions}
              {app_clause}
            GROUP BY YEAR(creation_datetime), WEEK(creation_datetime), tenant_id, COALESCE(app, 'Unknown')
            ORDER BY year DESC, week DESC, total_sessions DESC
        """
        return self._execute_query(query, params)

    def _parse_json_column(self, value) -> list:
        """Parse JSON string from Athena array_agg result into Python list of dicts."""
        if value is None:
            return []
        if isinstance(value, str):
            try:
                return json.loads(value)
            except json.JSONDecodeError:
                logger.warning(f"Failed to parse JSON column: {value[:100]}...")
                return []
        if isinstance(value, list):
            return value
        return []

    def _normalize_app_name(self, app_name: str) -> str:
        """Convert raw app names to human-readable format."""
        if not app_name:
            return "Unknown"

        # Known mappings for specific app names
        name_map = {
            "bellsnotes": "BellsNotes",
            "mednote": "MedNote",
            "telehealth": "Telehealth",
            "unknown": "Unknown",
        }
        lower = app_name.lower().strip()
        if lower in name_map:
            return name_map[lower]

        # Fallback: capitalize first letter of each word
        return app_name.title()

    def get_app_usage_summary(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
    ) -> Dict:
        """
        Get app usage summary metrics for tiles.
        Returns: total_apps_used, most_used_app, most_used_app_sessions, top_app_percentage
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            WITH app_sessions AS (
                SELECT
                    COALESCE(app, 'Unknown') AS app_name,
                    COUNT(*) AS session_count
                FROM {self._fqtn}
                WHERE {where} AND app IS NOT NULL
                GROUP BY COALESCE(app, 'Unknown')
            ),
            totals AS (
                SELECT SUM(session_count) AS total_sessions
                FROM app_sessions
            ),
            top_app AS (
                SELECT app_name, session_count
                FROM app_sessions
                ORDER BY session_count DESC
                LIMIT 1
            )
            SELECT
                (SELECT COUNT(*) FROM app_sessions) AS total_apps_used,
                (SELECT app_name FROM top_app) AS most_used_app,
                (SELECT session_count FROM top_app) AS most_used_app_sessions,
                (SELECT total_sessions FROM totals) AS total_sessions
        """
        results = self._execute_query(query, params)
        if not results or not results[0]:
            return {
                "total_apps_used": 0,
                "most_used_app": "N/A",
                "most_used_app_sessions": 0,
                "top_app_percentage": 0.0
            }

        row = results[0]
        total_sessions = row.get("total_sessions") or 0
        most_used_sessions = row.get("most_used_app_sessions") or 0
        top_app_pct = round((most_used_sessions / total_sessions * 100), 1) if total_sessions > 0 else 0.0
        most_used_app_raw = row.get("most_used_app") or "N/A"
        return {
            "total_apps_used": row.get("total_apps_used") or 0,
            "most_used_app": self._normalize_app_name(most_used_app_raw) if most_used_app_raw != "N/A" else "N/A",
            "most_used_app_sessions": most_used_sessions,
            "top_app_percentage": top_app_pct
        }

    def get_app_usage(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        """
        Get app usage details for table and chart.
        Returns: app_name, total_sessions, unique_users, total_audio_minutes, last_used_utc
        Sorted by total_sessions DESC.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                COALESCE(app, 'Unknown') AS app_name,
                COUNT(*) AS total_sessions,
                COUNT(DISTINCT user_id) AS unique_users,
                ROUND(SUM(CASE
                    WHEN audio_duration IS NOT NULL AND audio_duration != ''
                    THEN CAST(audio_duration AS DOUBLE) / 60.0
                    ELSE 0
                END), 1) AS total_audio_minutes,
                MAX(CAST(audit_datetime AS VARCHAR)) AS last_used_utc
            FROM {self._fqtn}
            WHERE {where} AND app IS NOT NULL
            GROUP BY COALESCE(app, 'Unknown')
            ORDER BY total_sessions DESC
        """
        results = self._execute_query(query, params)

        # Normalize app names for human readability
        for row in results:
            if "app_name" in row:
                row["app_name"] = self._normalize_app_name(row["app_name"])
        return results

    def get_practitioner_usage(
        self,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            practitioner=practitioner, program=program, location=location,
        )
        query = f"""
            SELECT
                user_id,
                COUNT(*) AS visits,
                COALESCE(SUM(CAST(audio_duration AS DOUBLE)), 0) AS total_duration,
                MAX(CAST(audit_datetime AS VARCHAR)) AS last_active
            FROM {self._fqtn}
            WHERE {where} AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY visits DESC
            LIMIT 50
        """
        return self._execute_query(query, params)

    def get_practitioner_engagement(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 100,
    ) -> List[Dict]:
        """
        Get practitioner engagement metrics for the Practitioner tile.
        Returns: user_id, completed_sessions, started_sessions, active_days_in_period,
                 sessions_per_active_day, completion_ratio, last_active_utc
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        params["lim"] = limit
        query = f"""
            WITH practitioner_stats AS (
                SELECT
                    user_id,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS completed_sessions,
                    COUNT(DISTINCT session_id) AS started_sessions,
                    COUNT(DISTINCT DATE(creation_datetime)) AS active_days_in_period,
                    MAX(audit_datetime) AS last_active_utc
                FROM {self._fqtn}
                WHERE {where} AND user_id IS NOT NULL
                GROUP BY user_id
            )
            SELECT
                user_id,
                completed_sessions,
                started_sessions,
                active_days_in_period,
                ROUND(CAST(completed_sessions AS DOUBLE) / NULLIF(active_days_in_period, 0), 1) AS sessions_per_active_day,
                ROUND(CAST(completed_sessions AS DOUBLE) / NULLIF(started_sessions, 0) * 100, 1) AS completion_ratio,
                last_active_utc
            FROM practitioner_stats
            ORDER BY completed_sessions DESC
            LIMIT %(lim)s
        """
        return self._execute_query(query, params)

    def get_practitioner_chart_data(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 10,
    ) -> List[Dict]:
        """
        Get top practitioners by completed sessions for horizontal bar chart.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        params["lim"] = limit
        query = f"""
            SELECT
                user_id,
                COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS completed_sessions
            FROM {self._fqtn}
            WHERE {where} AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY completed_sessions DESC
            LIMIT %(lim)s
        """
        return self._execute_query(query, params)

    def get_audit_user_summary(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        """
        Get user status summary for audit trail.
        Groups by user_id, counts statuses (QUEUED, IN_PROGRESS, FINALIZED),
        sorted by in_progress_count DESC, then queued_count DESC.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                user_id,
                COUNT(CASE WHEN status = 'QUEUED' THEN 1 END) AS queued_count,
                COUNT(CASE WHEN status = 'IN_PROGRESS' THEN 1 END) AS in_progress_count,
                COUNT(CASE WHEN status = 'FINALIZED' THEN 1 END) AS finalized_count,
                COUNT(*) AS total_actions,
                MAX(audit_datetime) AS last_activity_time
            FROM {self._fqtn}
            WHERE {where} AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY in_progress_count DESC, queued_count DESC
            LIMIT 500
        """
        return self._execute_query(query, params)

    def get_audit_top_practitioners(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 10,
    ) -> List[Dict]:
        """Get top practitioners by action count for simplified chart."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        params["lim"] = limit
        query = f"""
            SELECT
                user_id,
                COUNT(*) AS action_count
            FROM {self._fqtn}
            WHERE {where} AND user_id IS NOT NULL
            GROUP BY user_id
            ORDER BY action_count DESC
            LIMIT %(lim)s
        """
        return self._execute_query(query, params)

    # ------------------------------------------------------------------
    # Adoption & Analytics queries (NEW)
    # ------------------------------------------------------------------

    def get_user_retention(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """Get user retention metrics using half-range approach within filter period."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        resolved_start, resolved_end = self._resolve_filter_dates(start_date, end_date)
        sd = datetime.strptime(resolved_start[:10], "%Y-%m-%d")
        ed = datetime.strptime(resolved_end[:10], "%Y-%m-%d")
        midpoint = sd + (ed - sd) / 2
        params["range_midpoint"] = midpoint.strftime("%Y-%m-%d")

        query = f"""
            WITH first_half AS (
                SELECT DISTINCT user_id FROM {self._fqtn}
                WHERE user_id IS NOT NULL AND {where}
                  AND creation_datetime < CAST(%(range_midpoint)s AS timestamp)
            ),
            second_half AS (
                SELECT DISTINCT user_id FROM {self._fqtn}
                WHERE user_id IS NOT NULL AND {where}
                  AND creation_datetime >= CAST(%(range_midpoint)s AS timestamp)
            )
            SELECT
                (SELECT COUNT(*) FROM second_half) AS users_this_week,
                (SELECT COUNT(*) FROM first_half) AS users_last_week,
                (SELECT COUNT(*) FROM first_half f JOIN second_half s ON f.user_id = s.user_id) AS retained_users
        """
        results = self._execute_query(query, params)
        if not results:
            return {"users_this_week": 0, "users_last_week": 0, "retained_users": 0, "retention_rate": 0}

        row = results[0]
        users_last_week = row.get("users_last_week") or 0
        retained_users = row.get("retained_users") or 0
        retention_rate = round((retained_users / users_last_week * 100), 1) if users_last_week > 0 else 0
        return {
            "users_this_week": row.get("users_this_week") or 0,
            "users_last_week": users_last_week,
            "retained_users": retained_users,
            "retention_rate": retention_rate,
        }

    def get_peak_hours(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        days: int = 30,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get usage distribution by hour of day within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                HOUR(creation_datetime) AS hour_of_day,
                COUNT(*) AS event_count,
                COUNT(DISTINCT user_id) AS unique_users,
                COUNT(DISTINCT session_id) AS unique_sessions
            FROM {self._fqtn}
            WHERE {where}
            GROUP BY HOUR(creation_datetime)
            ORDER BY hour_of_day
        """
        return self._execute_query(query, params)

    def get_peak_days(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        days: int = 30,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get usage distribution by day of week (1=Sunday, 7=Saturday) within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                DAY_OF_WEEK(creation_datetime) AS day_of_week,
                COUNT(*) AS event_count,
                COUNT(DISTINCT user_id) AS unique_users,
                COUNT(DISTINCT session_id) AS unique_sessions
            FROM {self._fqtn}
            WHERE {where}
            GROUP BY DAY_OF_WEEK(creation_datetime)
            ORDER BY day_of_week
        """
        return self._execute_query(query, params)

    def get_session_funnel(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
    ) -> Dict:
        """Get session progression through lifecycle stages."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
        query = f"""
            SELECT
                COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN session_id END) AS sessions_created,
                COUNT(DISTINCT CASE WHEN event_name = 'Session Transcribed' THEN session_id END) AS sessions_transcribed,
                COUNT(DISTINCT CASE WHEN event_name = 'Session Updated' THEN session_id END) AS sessions_updated,
                COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN session_id END) AS sessions_finalized
            FROM {self._fqtn}
            WHERE {where}
        """
        results = self._execute_query(query, params)
        if not results:
            return {"sessions_created": 0, "sessions_transcribed": 0, "sessions_updated": 0, "sessions_finalized": 0}

        row = results[0]
        created = row.get("sessions_created") or 0
        return {
            "sessions_created": created,
            "sessions_transcribed": row.get("sessions_transcribed") or 0,
            "sessions_updated": row.get("sessions_updated") or 0,
            "sessions_finalized": row.get("sessions_finalized") or 0,
            "transcription_rate": round((row.get("sessions_transcribed") or 0) / created * 100, 1) if created > 0 else 0,
            "completion_rate": round((row.get("sessions_finalized") or 0) / created * 100, 1) if created > 0 else 0,
        }

    def get_app_usage_trend(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        months: int = 12,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get app usage (bellsnotes vs mednote) over time within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                DATE_FORMAT(creation_datetime, '%%Y-%%m') AS month,
                app,
                COUNT(*) AS event_count,
                COUNT(DISTINCT user_id) AS unique_users,
                COUNT(DISTINCT session_id) AS unique_sessions
            FROM {self._fqtn}
            WHERE app IS NOT NULL
              AND {where}
            GROUP BY DATE_FORMAT(creation_datetime, '%%Y-%%m'), app
            ORDER BY month DESC, app
        """
        return self._execute_query(query, params)

    def get_daily_active_users(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        days: int = 30,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get daily active users trend within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                DATE(creation_datetime) AS activity_date,
                COUNT(DISTINCT user_id) AS daily_active_users,
                COUNT(DISTINCT session_id) AS daily_sessions,
                COUNT(*) AS daily_events
            FROM {self._fqtn}
            WHERE {where}
              AND user_id IS NOT NULL
            GROUP BY DATE(creation_datetime)
            ORDER BY activity_date ASC
        """
        return self._execute_query(query, params)

    def get_user_cohorts(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        months: int = 12,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get user adoption cohorts (when users first joined) within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                DATE_FORMAT(first_activity, '%%Y-%%m') AS cohort_month,
                COUNT(*) AS new_users
            FROM (
                SELECT
                    user_id,
                    MIN(creation_datetime) AS first_activity
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL AND {where}
                GROUP BY user_id
            )
            GROUP BY DATE_FORMAT(first_activity, '%%Y-%%m')
            ORDER BY cohort_month ASC
        """
        return self._execute_query(query, params)

    def get_error_analysis(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 20,
    ) -> List[Dict]:
        """Get breakdown of errors for debugging within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        params["limit"] = self._validate_int(limit, "limit", 1, 100)
        query = f"""
            SELECT
                COALESCE(status_reason, 'No reason provided') AS error_type,
                COUNT(*) AS error_count,
                COUNT(DISTINCT tenant_id) AS affected_hospitals,
                COUNT(DISTINCT user_id) AS affected_users,
                MAX(creation_datetime) AS last_occurrence
            FROM {self._fqtn}
            WHERE (LOWER(COALESCE(status_reason, '')) LIKE '%%error%%'
               OR LOWER(COALESCE(status_reason, '')) LIKE '%%fail%%')
              AND {where}
            GROUP BY COALESCE(status_reason, 'No reason provided')
            ORDER BY error_count DESC
            LIMIT %(limit)s
        """
        return self._execute_query(query, params)

    def get_audio_distribution(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        """Get audio duration distribution by bucket within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                CASE
                    WHEN CAST(audio_duration AS DOUBLE) < 60 THEN '< 1 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 300 THEN '1-5 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 600 THEN '5-10 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 1800 THEN '10-30 min'
                    ELSE '> 30 min'
                END AS duration_bucket,
                COUNT(*) AS session_count,
                ROUND(AVG(CAST(audio_duration AS DOUBLE)) / 60, 1) AS avg_minutes
            FROM {self._fqtn}
            WHERE audio_duration IS NOT NULL AND audio_duration != ''
              AND {where}
            GROUP BY
                CASE
                    WHEN CAST(audio_duration AS DOUBLE) < 60 THEN '< 1 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 300 THEN '1-5 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 600 THEN '5-10 min'
                    WHEN CAST(audio_duration AS DOUBLE) < 1800 THEN '10-30 min'
                    ELSE '> 30 min'
                END
            ORDER BY MIN(CAST(audio_duration AS DOUBLE))
        """
        return self._execute_query(query, params)

    def get_adoption_users(
        self,
        page: int = 1,
        page_size: int = 25,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """Get user adoption data with first activity, total sessions, last active."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )

        # Athena doesn't support OFFSET, so fetch all and paginate in Python
        query = f"""
            SELECT
                user_id,
                MIN(creation_datetime) AS first_activity,
                MAX(creation_datetime) AS last_active,
                COUNT(DISTINCT session_id) AS total_sessions,
                COUNT(*) AS total_events,
                DATE_DIFF('day', MIN(creation_datetime), CAST(%(end_date)s AS timestamp)) AS days_since_first_use
            FROM {self._fqtn}
            WHERE user_id IS NOT NULL AND {where}
            GROUP BY user_id
            ORDER BY first_activity DESC
            LIMIT 1000
        """
        all_results = self._execute_query(query, params)

        # In-memory pagination
        total = len(all_results)
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size
        page_data = all_results[start_idx:end_idx]
        return {
            "data": page_data,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_pages": (total + page_size - 1) // page_size if page_size > 0 else 0,
        }

    def get_retention_trend(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        weeks: int = 12,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get weekly retention rate trend within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            WITH weekly_users AS (
                SELECT
                    date_trunc('week', creation_datetime) AS week_start,
                    user_id
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL
                  AND {where}
                GROUP BY date_trunc('week', creation_datetime), user_id
            ),
            weekly_counts AS (
                SELECT
                    week_start,
                    COUNT(DISTINCT user_id) AS users_count
                FROM weekly_users
                GROUP BY week_start
            ),
            retained AS (
                SELECT
                    w1.week_start,
                    COUNT(DISTINCT w1.user_id) AS retained_count
                FROM weekly_users w1
                JOIN weekly_users w2 ON w1.user_id = w2.user_id
                    AND w2.week_start = w1.week_start - INTERVAL '7' DAY
                GROUP BY w1.week_start
            )
            SELECT
                DATE_FORMAT(wc.week_start, '%%Y-%%m-%%d') AS week,
                wc.users_count AS active_users,
                COALESCE(r.retained_count, 0) AS retained_users,
                ROUND(COALESCE(r.retained_count, 0) * 100.0 / NULLIF(LAG(wc.users_count) OVER (ORDER BY wc.week_start), 0), 1) AS retention_rate
            FROM weekly_counts wc
            LEFT JOIN retained r ON wc.week_start = r.week_start
            ORDER BY wc.week_start ASC
        """
        return self._execute_query(query, params)

    def get_cumulative_users(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        months: int = 12,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get cumulative user growth over time within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                DATE_FORMAT(first_activity, '%%Y-%%m') AS month,
                COUNT(*) AS new_users,
                SUM(COUNT(*)) OVER (ORDER BY DATE_FORMAT(first_activity, '%%Y-%%m')) AS cumulative_users
            FROM (
                SELECT
                    user_id,
                    MIN(creation_datetime) AS first_activity
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL AND {where}
                GROUP BY user_id
            )
            GROUP BY DATE_FORMAT(first_activity, '%%Y-%%m')
            ORDER BY month ASC
        """
        return self._execute_query(query, params)

    # ------------------------------------------------------------------
    # Adoption Redesign: Activation Rate, Note Edit Rate, Tenant Readiness
    # ------------------------------------------------------------------

    def get_activation_rate(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """
        FIXED-WINDOW METRIC: Always compares current ISO week vs previous ISO week.
        Not affected by user-selected date range. This is intentional — activation
        rate is an operational metric that tracks week-over-week progress.

        Get user-level activation rate: of users who created a session,
        what % had at least one reach FINALIZED? Current week + WoW delta.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            WITH current_week AS (
                SELECT
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM {self._fqtn}
                WHERE {where}
                  AND user_id IS NOT NULL
                  AND date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE)
            ),
            prev_week AS (
                SELECT
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM {self._fqtn}
                WHERE {where}
                  AND user_id IS NOT NULL
                  AND date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE - INTERVAL '7' DAY)
            )
            SELECT
                cw.users_started AS current_started,
                cw.users_finalized AS current_finalized,
                pw.users_started AS prev_started,
                pw.users_finalized AS prev_finalized
            FROM current_week cw, prev_week pw
        """
        results = self._execute_query(query, params)
        if not results:
            return {"activation_rate": 0, "users_started": 0, "users_finalized": 0, "change": 0, "trend": "neutral"}

        row = results[0]
        cur_started = row.get("current_started") or 0
        cur_finalized = row.get("current_finalized") or 0
        prev_started = row.get("prev_started") or 0
        prev_finalized = row.get("prev_finalized") or 0
        cur_rate = round((cur_finalized / cur_started * 100), 1) if cur_started > 0 else 0
        prev_rate = round((prev_finalized / prev_started * 100), 1) if prev_started > 0 else 0
        change = round(cur_rate - prev_rate, 1)
        trend = "up" if change > 0 else ("down" if change < 0 else "neutral")
        return {
            "activation_rate": cur_rate,
            "users_started": cur_started,
            "users_finalized": cur_finalized,
            "change": change,
            "trend": trend,
            "time_scope": "current_week",
        }

    def get_activation_trend(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        location: Optional[str] = None,
        weeks: int = 12,  # deprecated, kept for backward compat
    ) -> List[Dict]:
        """Get weekly activation rate trend within filter range."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            WITH weekly_activation AS (
                SELECT
                    date_trunc('week', creation_datetime) AS week_start,
                    COUNT(DISTINCT CASE WHEN event_name = 'Session Created' THEN user_id END) AS users_started,
                    COUNT(DISTINCT CASE WHEN status = 'FINALIZED' THEN user_id END) AS users_finalized
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL
                  AND {where}
                GROUP BY date_trunc('week', creation_datetime)
            )
            SELECT
                DATE_FORMAT(week_start, '%%Y-%%m-%%d') AS week,
                users_started,
                users_finalized,
                ROUND(CAST(users_finalized AS DOUBLE) / NULLIF(users_started, 0) * 100, 1) AS activation_rate
            FROM weekly_activation
            ORDER BY week_start ASC
        """
        return self._execute_query(query, params)

    def get_note_edit_rate(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """
        Get note edit rate: % of finalized sessions where practitioner
        edited the AI-generated summary.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )
        query = f"""
            SELECT
                COUNT(CASE WHEN status = 'FINALIZED' THEN 1 END) AS finalized_count,
                COUNT(CASE WHEN edited_summary_uri IS NOT NULL THEN 1 END) AS edited_count
            FROM {self._fqtn}
            WHERE {where}
        """
        results = self._execute_query(query, params)
        if not results:
            return {"edit_rate": 0, "edited_count": 0, "finalized_count": 0}

        row = results[0]
        finalized = row.get("finalized_count") or 0
        edited = row.get("edited_count") or 0
        rate = round((edited / finalized * 100), 1) if finalized > 0 else 0
        return {
            "edit_rate": rate,
            "edited_count": edited,
            "finalized_count": finalized,
        }

    def get_tenant_adoption_readiness(
        self,
        location: Optional[str] = None,
    ) -> List[Dict]:
        """
        FIXED-WINDOW METRIC: Uses current week for active users, 14-day lookback for
        finalized/activation. Not affected by user-selected date range.

        Get tenant-level adoption readiness: active users, finalized sessions,
        activation rate, and readiness badge per tenant.
        """
        where, params = self._build_filter_clause(location=location, allow_unbounded=True)
        query = f"""
            WITH tenant_stats AS (
                SELECT
                    tenant_id,
                    COUNT(DISTINCT CASE
                        WHEN date_trunc('week', creation_datetime) = date_trunc('week', CURRENT_DATE)
                        THEN user_id END) AS active_users_this_week,
                    COUNT(DISTINCT CASE
                        WHEN status = 'FINALIZED'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN session_id END) AS finalized_14d,
                    COUNT(DISTINCT CASE
                        WHEN event_name = 'Session Created'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN user_id END) AS users_started_14d,
                    COUNT(DISTINCT CASE
                        WHEN status = 'FINALIZED'
                        AND creation_datetime >= CURRENT_DATE - INTERVAL '14' DAY
                        THEN user_id END) AS users_finalized_14d,
                    MIN(creation_datetime) AS first_event_ever
                FROM {self._fqtn}
                WHERE tenant_id IS NOT NULL
                  AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
                  AND {where}
                GROUP BY tenant_id
            )
            SELECT
                tenant_id,
                active_users_this_week,
                finalized_14d,
                users_started_14d,
                users_finalized_14d,
                ROUND(CAST(users_finalized_14d AS DOUBLE) / NULLIF(users_started_14d, 0) * 100, 1) AS activation_rate,
                first_event_ever
            FROM tenant_stats
            ORDER BY active_users_this_week DESC, finalized_14d DESC
        """
        return self._execute_query(query, params)

    # ------------------------------------------------------------------
    # Raw-row queries (for detail tables that genuinely need rows)
    # ------------------------------------------------------------------

    def get_all_data(
        self,
        limit: Optional[int] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        status: Optional[str] = None,
        user_id: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=user_id, program=program, location=location,
            status=status,
        )
        cols = ", ".join(self.EXPORT_COLUMNS)
        query = f"SELECT {cols} FROM {self._fqtn} WHERE {where} ORDER BY creation_datetime DESC"
        if limit:
            query += " LIMIT %(limit)s"
            params["limit"] = limit
        return self._execute_query(query, params)

    def get_unsigned_notes_data(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        user_id: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 1000,
    ) -> List[Dict]:
        """Get unsigned/non-finalized notes with only the columns needed."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=user_id, program=program, location=location,
        )
        query = f"""
            SELECT session_id, user_id, creation_datetime, status
            FROM {self._fqtn}
            WHERE {where} AND status != 'FINALIZED'
            ORDER BY creation_datetime ASC
            LIMIT %(limit)s
        """
        params["limit"] = limit
        return self._execute_query(query, params)

    def get_audit_summary_data(
        self,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
        practitioner: Optional[str] = None,
        program: Optional[str] = None,
        location: Optional[str] = None,
        limit: int = 1000,
    ) -> List[Dict]:
        """Get audit summary data with only the columns needed for the audit table."""
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date,
            practitioner=practitioner, program=program, location=location,
        )
        query = f"""
            SELECT audit_datetime, event_name, user_id, status
            FROM {self._fqtn}
            WHERE {where}
            ORDER BY creation_datetime DESC
            LIMIT %(limit)s
        """
        params["limit"] = limit
        return self._execute_query(query, params)

    def get_filter_options(self, location: Optional[str] = None) -> Dict[str, List[str]]:
        where, params = self._build_filter_clause(location=location, allow_unbounded=True)
        query = f"""
            SELECT
                array_agg(DISTINCT user_id) AS practitioners,
                array_agg(DISTINCT app) AS programs,
                array_agg(DISTINCT tenant_id) AS hospitals,
                array_agg(DISTINCT note_format) AS note_formats
            FROM {self._fqtn}
            WHERE {where}
        """
        results = self._execute_query(query, params)
        if not results:
            return {"practitioners": [], "programs": [], "hospitals": [], "locations": [], "noteFormats": []}

        row = results[0]
        practitioners = self._normalize_list_field(row.get("practitioners"))
        programs = self._normalize_list_field(row.get("programs"))
        hospitals = self._normalize_list_field(row.get("hospitals"))
        note_formats = self._normalize_list_field(row.get("note_formats"))
        return {
            "practitioners": sorted([str(v) for v in practitioners if v is not None]),
            "programs": sorted([str(v) for v in programs if v is not None]),
            "hospitals": sorted([str(v) for v in hospitals if v is not None]),
            "locations": sorted([str(v) for v in hospitals if v is not None]),  # Keep for backward compatibility
            "noteFormats": sorted([str(v) for v in note_formats if v is not None]),
        }

    def _normalize_list_field(self, value) -> List:
        if value is None:
            return []
        if isinstance(value, list):
            return value
        if isinstance(value, tuple):
            return list(value)
        if isinstance(value, set):
            return list(value)
        if isinstance(value, str):
            trimmed = value.strip()
            if not trimmed:
                return []
            if (trimmed.startswith("[") and trimmed.endswith("]")) or (
                trimmed.startswith("{") and trimmed.endswith("}")
            ):
                try:
                    parsed = literal_eval(trimmed)
                    if isinstance(parsed, (list, tuple, set)):
                        return list(parsed)
                except Exception:
                    pass
            if "," in trimmed:
                return [item.strip() for item in trimmed.split(",") if item.strip()]
            return [trimmed]
        try:
            return list(value)
        except TypeError:
            return [value]

    def get_recent_data(self, limit: int = 100) -> List[Dict]:
        return self.get_all_data(limit=limit)

    # ------------------------------------------------------------------
    # Weekly analytics (current week: Monday 00:00 to next Monday 00:00)
    # ------------------------------------------------------------------

    def get_weekly_tenant_summary(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location
        )

        exclusions = ""
        if not location:
            exclusions = """
              AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
            """

        query = f"""
            SELECT
                tenant_id,
                COALESCE(app, 'Unknown') AS app,
                COUNT(DISTINCT user_id) AS weekly_active_users,
                COUNT(*) AS total_sessions,
                ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_duration_minutes,
                ROUND(AVG(TRY_CAST(audio_duration AS DOUBLE)) / 60.0, 1) AS avg_duration_minutes
            FROM {self._fqtn}
            WHERE event_name = 'Session Transcribed'
              AND user_id IS NOT NULL
              AND {where}
              {exclusions}
            GROUP BY tenant_id, COALESCE(app, 'Unknown')
            ORDER BY tenant_id, total_sessions DESC, app
        """
        return self._execute_query(query, params)

    def get_weekly_user_trends(
        self,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> List[Dict]:
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location
        )

        exclusions = ""
        if not location:
            exclusions = """
              AND NOT regexp_like(tenant_id, '(NSE|Test|Support|CGIAV)')
            """

        query = f"""
            SELECT
                date_trunc('week', creation_datetime) AS week_start,
                COUNT(DISTINCT user_id) AS users,
                COUNT(*) AS total_sessions,
                ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_duration_minutes
            FROM {self._fqtn}
            WHERE event_name = 'Session Transcribed'
              AND user_id IS NOT NULL
              AND {where}
              {exclusions}
            GROUP BY date_trunc('week', creation_datetime)
            ORDER BY week_start ASC
        """
        return self._execute_query(query, params)

    def get_report_metrics(
        self,
        report_type: str,
        location: Optional[str] = None,
        start_date: Optional[str] = None,
        end_date: Optional[str] = None,
    ) -> Dict:
        """
        Get aggregated metrics for recurring reports.
        report_type: 'weekly-usage' (global) or 'tenant-activity' (tenant-scoped)

        Previously made 3 sequential Athena queries; now runs as a single CTE query
        to eliminate 2 round-trip cold-start costs.
        """
        where, params = self._build_filter_clause(
            start_date=start_date, end_date=end_date, location=location,
        )

        query = f"""
            WITH
            -- Period metrics: sessions and audio for the selected date range
            weekly_metrics AS (
                SELECT
                    COUNT(DISTINCT user_id)    AS weekly_active_users,
                    COUNT(DISTINCT session_id) AS total_sessions,
                    ROUND(SUM(COALESCE(TRY_CAST(audio_duration AS DOUBLE), 0)) / 60.0, 1) AS total_audio_minutes
                FROM {self._fqtn}
                WHERE event_name = 'Session Transcribed'
                  AND {where}
                  AND user_id IS NOT NULL
            ),
            -- Unique users in the selected period (all event types)
            unique_users AS (
                SELECT COUNT(DISTINCT user_id) AS all_time_unique_users
                FROM {self._fqtn}
                WHERE user_id IS NOT NULL
                  AND {where}
            ),
            -- Top apps ranked by session count; ROW_NUMBER used to slice top 3 safely
            app_ranked AS (
                SELECT
                    COALESCE(app, 'Unknown') AS app_name,
                    COUNT(*)                 AS session_count,
                    ROW_NUMBER() OVER (ORDER BY COUNT(*) DESC) AS rn
                FROM {self._fqtn}
                WHERE event_name = 'Session Transcribed'
                  AND {where}
                  AND app IS NOT NULL
                GROUP BY COALESCE(app, 'Unknown')
            ),
            -- Collapse top 3 apps into a single formatted string
            app_breakdown_cte AS (
                SELECT COALESCE(
                    array_join(
                        array_agg(app_name || ': ' || CAST(session_count AS VARCHAR)
                                  ORDER BY session_count DESC),
                        ', '
                    ),
                    'No data'
                ) AS val
                FROM app_ranked
                WHERE rn <= 3
            )
            SELECT
                (SELECT weekly_active_users   FROM weekly_metrics) AS weekly_active_users,
                (SELECT total_sessions        FROM weekly_metrics) AS total_sessions,
                (SELECT total_audio_minutes   FROM weekly_metrics) AS total_audio_minutes,
                (SELECT all_time_unique_users FROM unique_users)   AS all_time_unique_users,
                (SELECT val                   FROM app_breakdown_cte) AS app_breakdown
        """
        rows = self._execute_query(query, params)
        row = rows[0] if rows else {}

        app_breakdown = row.get("app_breakdown") or "No data"
        result = {
            "weekly_active_users":  int(row.get("weekly_active_users")   or 0),
            "all_time_unique_users": int(row.get("all_time_unique_users") or 0),
            "total_sessions":        int(row.get("total_sessions")        or 0),
            "total_audio_minutes": float(row.get("total_audio_minutes")   or 0),
        }

        if report_type == "weekly-usage":
            result["app_usage_breakdown"] = app_breakdown
        else:
            result["tenant_id"] = location or "All"
            result["app_usage_summary"] = app_breakdown

        return result
