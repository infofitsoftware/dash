"""
Pydantic models for API request/response validation
"""
from pydantic import BaseModel
from typing import Optional, Union

class Metric(BaseModel):
    label: str
    value: Union[float, str, int]
    change: float
    trend: str
    unit: Optional[str] = None
    subtext: Optional[str] = None
    helper: Optional[str] = None
    precision: Optional[int] = None

class TopUser(BaseModel):
    name: str
    visits: int
    sessions: int = 0
    totalTime: str = None
    tenant: str = None

class TimesData(BaseModel):
    month: str
    recording: float
    processing: float
    createdToSign: float

class ServiceUsageItem(BaseModel):
    serviceName: str
    usageCount: int
    totalTime: str
    lastUsed: str

class DeliveryScheduleItem(BaseModel):
    reportName: str
    frequency: str
    nextDelivery: str
    status: str

class PractitionerUsageItem(BaseModel):
    practitionerName: str
    visits: int
    totalTime: str
    lastActive: str

class UnsignedNoteItem(BaseModel):
    noteId: str
    practitioner: str
    createdDate: str
    daysPending: int

# ---------------------------------------------------------------------------
# Adoption & Analytics models (NEW)
# ---------------------------------------------------------------------------

class RetentionMetrics(BaseModel):
    users_this_week: int
    users_last_week: int
    retained_users: int
    retention_rate: float

class UserCohort(BaseModel):
    cohort_month: str
    new_users: int

class DailyActiveUsersItem(BaseModel):
    activity_date: str
    daily_active_users: int
    daily_sessions: int
    daily_events: int

class AdoptionUser(BaseModel):
    user_id: str
    first_activity: str
    last_active: str
    total_sessions: int
    total_events: int
    days_since_first_use: int

class RetentionTrendItem(BaseModel):
    week: str
    active_users: int
    retained_users: int
    retention_rate: Optional[float] = None

class CumulativeUsersItem(BaseModel):
    month: str
    new_users: int
    cumulative_users: int

class PeakHourItem(BaseModel):
    hour: int
    label: str
    events: int
    users: int
    sessions: int

class PeakDayItem(BaseModel):
    dayOfWeek: int
    dayName: str
    events: int
    users: int
    sessions: int

class SessionFunnel(BaseModel):
    sessions_created: int
    sessions_transcribed: int
    sessions_updated: int
    sessions_finalized: int
    transcription_rate: float
    completion_rate: float

class AppUsageTrendItem(BaseModel):
    month: str
    # Dynamic fields for each app (bellsnotes, mednote, etc.)

class ErrorAnalysisItem(BaseModel):
    errorType: str
    count: int
    affectedHospitals: int
    affectedUsers: int
    lastOccurrence: str

class AudioDistributionItem(BaseModel):
    bucket: str
    count: int
    avgMinutes: float

