"""
Unit tests for DatabaseService SQL builder and date filter handling.
"""
import pytest
from unittest.mock import MagicMock, patch
from database_service import DatabaseService, DatabaseError

class TestBuildFilterClause:
    """Tests for the _build_filter_clause method."""

    @pytest.fixture
    def db_service(self):
        """Create a DatabaseService instance with mocked AWS credentials."""
        with patch.dict('os.environ', {
            'AWS_ACCESS_KEY_ID': 'test_key',
            'AWS_SECRET_ACCESS_KEY': 'test_secret',
            'AWS_REGION': 'us-east-2'
        }):
            with patch('database_service.boto3.Session'):
                return DatabaseService()

    def test_no_filters_applies_default_lookback(self, db_service):
        """Test that no filters applies 30-day default lookback."""
        clause, params = db_service._build_filter_clause()
        assert "creation_datetime >= CAST(%(start_date)s AS timestamp)" in clause
        assert "creation_datetime < CAST(%(end_date)s AS timestamp)" in clause
        assert "start_date" in params
        assert "end_date" in params

    def test_allow_unbounded_no_dates(self, db_service):
        """Test allow_unbounded=True with no dates returns no date clauses."""
        clause, params = db_service._build_filter_clause(allow_unbounded=True)
        assert clause == "1=1"
        assert params == {}

    def test_start_date_filter(self, db_service):
        """Test with only start_date filter — end_date defaults to now+1."""
        clause, params = db_service._build_filter_clause(start_date="2024-01-01")
        assert "creation_datetime >= CAST(%(start_date)s AS timestamp)" in clause
        assert "creation_datetime < CAST(%(end_date)s AS timestamp)" in clause
        assert params["start_date"] == "2024-01-01"
        assert "end_date" in params

    def test_end_date_filter(self, db_service):
        """Test with only end_date filter."""
        clause, params = db_service._build_filter_clause(end_date="2024-12-31")
        assert "creation_datetime < CAST(%(end_date)s AS timestamp)" in clause
        # end_date gets +1 day (exclusive upper bound)
        assert "end_date" in params

    def test_date_range_filter(self, db_service):
        """Test with both start and end date filters within MAX_RANGE_DAYS."""
        clause, params = db_service._build_filter_clause(
            start_date="2024-01-01",
            end_date="2024-03-31"
        )
        assert "creation_datetime >= CAST(%(start_date)s AS timestamp)" in clause
        assert "creation_datetime < CAST(%(end_date)s AS timestamp)" in clause
        assert params["start_date"] == "2024-01-01"
        assert params["end_date"] == "2024-04-01"  # +1 day exclusive bound

    def test_practitioner_filter(self, db_service):
        """Test with practitioner filter."""
        clause, params = db_service._build_filter_clause(practitioner="user123")
        assert "user_id = %(practitioner)s" in clause
        assert params["practitioner"] == "user123"

    def test_program_filter(self, db_service):
        """Test with program filter."""
        clause, params = db_service._build_filter_clause(program="scribe")
        assert "app = %(program)s" in clause
        assert params["program"] == "scribe"

    def test_location_filter(self, db_service):
        """Test with location filter."""
        clause, params = db_service._build_filter_clause(location="hospital1")
        assert "tenant_id = %(location)s" in clause
        assert params["location"] == "hospital1"

    def test_status_filter(self, db_service):
        """Test with status filter."""
        clause, params = db_service._build_filter_clause(status="FINALIZED")
        assert "status = %(status)s" in clause
        assert params["status"] == "FINALIZED"

    def test_all_filters_combined(self, db_service):
        """Test with all filters applied."""
        clause, params = db_service._build_filter_clause(
            start_date="2024-01-01",
            end_date="2024-06-30",
            practitioner="user123",
            program="scribe",
            location="hospital1",
            status="FINALIZED"
        )
        # Should have 7 clauses: 1=1 + 6 filters
        assert clause.count(" AND ") == 6
        assert len(params) == 6

    def test_filter_clause_uses_and_operator(self, db_service):
        """Test that filters are combined with AND operator."""
        clause, _ = db_service._build_filter_clause(
            start_date="2024-01-01",
            practitioner="user123"
        )
        assert " AND " in clause

class TestResolveDates:
    """Tests for the _resolve_dates helper function in dashboard routes."""

    def test_date_range_passthrough(self):
        """Test that date range is passed through unchanged."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates("2024-01-01", "2024-01-31", None, None)
        assert start == "2024-01-01"
        assert end == "2024-01-31"

    def test_month_range_to_date_range(self):
        """Test conversion from month range to date range."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates(None, None, "2024-01", "2024-03")
        assert start == "2024-01-01"
        assert end == "2024-03-31"

    def test_month_range_february_non_leap_year(self):
        """Test February end date in non-leap year."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates(None, None, "2023-02", "2023-02")
        assert start == "2023-02-01"
        assert end == "2023-02-28"

    def test_month_range_february_leap_year(self):
        """Test February end date in leap year."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates(None, None, "2024-02", "2024-02")
        assert start == "2024-02-01"
        assert end == "2024-02-29"

    def test_month_range_december(self):
        """Test December end date (31 days)."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates(None, None, "2024-12", "2024-12")
        assert start == "2024-12-01"
        assert end == "2024-12-31"

    def test_date_range_takes_precedence(self):
        """Test that date range takes precedence over month range."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates("2024-01-15", "2024-01-20", "2024-01", "2024-03")
        assert start == "2024-01-15"
        assert end == "2024-01-20"

    def test_no_dates_provided(self):
        """Test when no dates are provided."""
        from api.routes.dashboard import _resolve_dates
        start, end = _resolve_dates(None, None, None, None)
        assert start is None
        assert end is None

class TestResolveFilterDates:
    """Tests for the _resolve_filter_dates method."""

    @pytest.fixture
    def db_service(self):
        """Create a DatabaseService instance with mocked AWS credentials."""
        with patch.dict('os.environ', {
            'AWS_ACCESS_KEY_ID': 'test_key',
            'AWS_SECRET_ACCESS_KEY': 'test_secret',
            'AWS_REGION': 'us-east-2'
        }):
            with patch('database_service.boto3.Session'):
                return DatabaseService()

    def test_defaults_to_30_day_lookback(self, db_service):
        """Test _resolve_filter_dates returns 30-day default when no dates given."""
        from datetime import datetime
        start, end = db_service._resolve_filter_dates()
        sd = datetime.strptime(start, "%Y-%m-%d")
        ed = datetime.strptime(end, "%Y-%m-%d")
        assert (ed - sd).days == 31  # 30 days + 1 (exclusive end)

    def test_explicit_dates_passthrough(self, db_service):
        """Test explicit dates are returned with end +1 day."""
        start, end = db_service._resolve_filter_dates("2024-01-01", "2024-01-31")
        assert start == "2024-01-01"
        assert end == "2024-02-01"  # +1 day for exclusive bound

    def test_clamps_max_range(self, db_service):
        """Test that dates exceeding MAX_RANGE_DAYS are clamped."""
        from datetime import datetime
        start, end = db_service._resolve_filter_dates("2024-01-01", "2025-01-01")
        sd = datetime.strptime(start, "%Y-%m-%d")
        ed = datetime.strptime(end, "%Y-%m-%d")
        assert (ed - sd).days <= db_service.MAX_RANGE_DAYS + 1


class TestDatabaseError:
    """Tests for the DatabaseError exception."""

    def test_database_error_message(self):
        """Test DatabaseError stores message correctly."""
        error = DatabaseError("Connection failed")
        assert error.message == "Connection failed"
        assert str(error) == "Connection failed"

    def test_database_error_with_original(self):
        """Test DatabaseError stores original exception."""
        original = ValueError("Original error")
        error = DatabaseError("Wrapped error", original_error=original)
        assert error.message == "Wrapped error"
        assert error.original_error == original

class TestCheckConnection:
    """Tests for the check_connection method."""

    @pytest.fixture
    def db_service(self):
        """Create a DatabaseService instance with mocked AWS credentials."""
        with patch.dict('os.environ', {
            'AWS_ACCESS_KEY_ID': 'test_key',
            'AWS_SECRET_ACCESS_KEY': 'test_secret',
            'AWS_REGION': 'us-east-2'
        }):
            with patch('database_service.boto3.Session'):
                return DatabaseService()

    def test_check_connection_healthy(self, db_service):
        """Test healthy connection check."""
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_conn.cursor.return_value = mock_cursor

        with patch.object(db_service, '_new_connection', return_value=mock_conn):
            result = db_service.check_connection()

        assert result["status"] == "healthy"
        assert "latency_ms" in result

    def test_check_connection_unhealthy(self, db_service):
        """Test unhealthy connection check."""
        with patch.object(db_service, '_new_connection', side_effect=Exception("Connection refused")):
            result = db_service.check_connection()

        assert result["status"] == "unhealthy"
        assert "error" in result
        assert "latency_ms" in result

if __name__ == "__main__":
    pytest.main([__file__, "-v"])
