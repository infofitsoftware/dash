import React, { useState, useEffect } from 'react'
import axios from 'axios'
import DataTable from './DataTable'
import SkeletonLoader from './SkeletonLoader'
import MetricCard from './MetricCard'
import UserStatusSummaryTable from './UserStatusSummaryTable'
import ExpandableReportsTable from './ExpandableReportsTable'
import {
  AuditStatusChart, TopPractitionersChart, ActionTypeDistributionChart,
  AppUsageChart,
  PractitionerUsageChart, PractitionerSessionsChart,
  UnsignedNotesTrendChart, UnsignedNotesByPractitionerChart,
  SessionFunnelChart, ActivationTrendChart,
  WeeklyUserTrendsChart
} from './SectionCharts'
import PractitionerEngagementTable from './PractitionerEngagementTable'
import TenantAdoptionTable from './TenantAdoptionTable'
import './ReportSection.css'
import { API_BASE_URL } from '../config.js'

function ReportSection({ sectionId, data, loading, activeFilters }) {
  // State for adoption section (redesigned)
  const [adoptionData, setAdoptionData] = useState({
    activationRate: null,
    activationTrend: [],
    editRate: null,
    sessionFunnel: null,
    tenantReadiness: [],
  })
  const [adoptionChartsLoading, setAdoptionChartsLoading] = useState(false)
  const [weeklyTrendData, setWeeklyTrendData] = useState([])
  const [weeklyTrendLoading, setWeeklyTrendLoading] = useState(false)
  const tenantLocation = activeFilters?.location || null
  const dateRange = activeFilters?.dateRange || null
  const monthRange = activeFilters?.monthRange || null

  // State for audit section (User Status Summary and Top Practitioners)
  const [userStatusData, setUserStatusData] = useState([])
  const [userStatusLoading, setUserStatusLoading] = useState(false)
  const [topPractitionersData, setTopPractitionersData] = useState([])
  const [selectedUserFilter, setSelectedUserFilter] = useState(null)
  const [isRawTableExpanded, setIsRawTableExpanded] = useState(false)

  // State for app usage summary (tiles)
  const [appUsageSummary, setAppUsageSummary] = useState(null)
  const [appUsageSummaryLoading, setAppUsageSummaryLoading] = useState(false)

  // State for practitioner engagement chart
  const [practitionerChartData, setPractitionerChartData] = useState([])
  const [practitionerChartLoading, setPractitionerChartLoading] = useState(false)

  // Fetch adoption data when section changes to adoption
  useEffect(() => {
    if (sectionId !== 'app-usage') return
    if (!tenantLocation) {
      setAdoptionData({
        activationRate: null,
        activationTrend: [],
        editRate: null,
        sessionFunnel: null,
        tenantReadiness: [],
      })
      setAdoptionChartsLoading(false)
      return
    }
    fetchAdoptionData(tenantLocation, dateRange, monthRange)
  }, [sectionId, tenantLocation, dateRange, monthRange])

  useEffect(() => {
    if (sectionId !== 'weekly') return
    if (!tenantLocation) {
      setWeeklyTrendData([])
      setWeeklyTrendLoading(false)
      return
    }
    fetchWeeklyTrendData(tenantLocation, dateRange, monthRange)
  }, [sectionId, tenantLocation, dateRange, monthRange])

  // Fetch audit-specific data (User Status Summary and Top Practitioners)
  useEffect(() => {
    if (sectionId !== 'audit') return
    if (!tenantLocation) {
      setUserStatusData([])
      setTopPractitionersData([])
      setUserStatusLoading(false)
      setSelectedUserFilter(null)
      return
    }
    fetchAuditSpecificData(tenantLocation, dateRange, monthRange)
  }, [sectionId, tenantLocation, dateRange, monthRange])

  // Fetch app usage summary for tiles
  useEffect(() => {
    if (sectionId !== 'app-usage') return
    if (!tenantLocation) {
      setAppUsageSummary(null)
      setAppUsageSummaryLoading(false)
      return
    }
    fetchAppUsageSummary(tenantLocation, dateRange, monthRange)
  }, [sectionId, tenantLocation, dateRange, monthRange])

  // Fetch practitioner chart data when section changes to practitioner
  useEffect(() => {
    if (sectionId !== 'practitioner') return
    if (!tenantLocation) {
      setPractitionerChartData([])
      setPractitionerChartLoading(false)
      return
    }
    fetchPractitionerChartData(tenantLocation, dateRange, monthRange)
  }, [sectionId, tenantLocation, dateRange, monthRange])

  const fetchAppUsageSummary = async (location, range = null, month = null) => {
    setAppUsageSummaryLoading(true)
    try {
      const params = new URLSearchParams()
      if (range) {
        params.append('start_date', range.start)
        params.append('end_date', range.end)
      } else if (month) {
        params.append('start_month', month.start)
        params.append('end_month', month.end)
      }
      if (location) {
        params.append('location', location)
      }
      const urlSuffix = params.toString() ? `?${params.toString()}` : ''
      const response = await axios.get(`${API_BASE_URL}/api/app-usage-summary${urlSuffix}`)
      setAppUsageSummary(response.data || null)
    } catch (err) {
      console.error('Error fetching app usage summary:', err)
      setAppUsageSummary(null)
    } finally {
      setAppUsageSummaryLoading(false)
    }
  }

  const fetchPractitionerChartData = async (location, range = null, month = null) => {
    setPractitionerChartLoading(true)
    try {
      const params = new URLSearchParams()
      if (range) {
        params.append('start_date', range.start)
        params.append('end_date', range.end)
      } else if (month) {
        params.append('start_month', month.start)
        params.append('end_month', month.end)
      }
      if (location) {
        params.append('location', location)
      }
      const urlSuffix = params.toString() ? `?${params.toString()}` : ''
      const response = await axios.get(`${API_BASE_URL}/api/practitioner-chart${urlSuffix}`)
      setPractitionerChartData(response.data || [])
    } catch (err) {
      console.error('Error fetching practitioner chart data:', err)
      setPractitionerChartData([])
    } finally {
      setPractitionerChartLoading(false)
    }
  }

  const fetchAuditSpecificData = async (location, range = null, month = null) => {
    setUserStatusLoading(true)
    setSelectedUserFilter(null)
    try {
      const params = new URLSearchParams()
      if (range) {
        params.append('start_date', range.start)
        params.append('end_date', range.end)
      } else if (month) {
        params.append('start_month', month.start)
        params.append('end_month', month.end)
      }
      if (location) {
        params.append('location', location)
      }
      const urlSuffix = params.toString() ? `?${params.toString()}` : ''

      const [userSummaryRes, topPractRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/audit-user-summary${urlSuffix}`),
        axios.get(`${API_BASE_URL}/api/audit-top-practitioners${urlSuffix}`)
      ])

      setUserStatusData(userSummaryRes.data || [])
      setTopPractitionersData(topPractRes.data || [])
    } catch (err) {
      console.error('Error fetching audit data:', err)
      setUserStatusData([])
      setTopPractitionersData([])
    } finally {
      setUserStatusLoading(false)
    }
  }

  // Handle user drill-down for audit section
  const handleUserClick = (userId) => {
    setSelectedUserFilter(userId)
  }

  const handleClearUserFilter = () => {
    setSelectedUserFilter(null)
  }

  // Handle practitioner drill-down - navigate to audit trail with practitioner filter
  const handlePractitionerClick = (practitionerId) => {
    const params = new URLSearchParams(window.location.search)
    params.set('section', 'audit')
    params.set('practitioner', practitionerId)
    if (tenantLocation) {
      params.set('tenant', tenantLocation)
    }
    window.location.search = params.toString()
  }

  const fetchAdoptionData = async (location, range = null, month = null) => {
    setAdoptionChartsLoading(true)
    try {
      const params = new URLSearchParams()
      if (range) {
        params.append('start_date', range.start)
        params.append('end_date', range.end)
      } else if (month) {
        params.append('start_month', month.start)
        params.append('end_month', month.end)
      }
      if (location) {
        params.append('location', location)
      }
      const urlSuffix = params.toString() ? `?${params.toString()}` : ''

      // Single consolidated API call (replaces 5 separate calls / 5 Athena queries)
      const response = await axios.get(`${API_BASE_URL}/api/adoption-consolidated${urlSuffix}`)
      const data = response.data || {}

      setAdoptionData({
        activationRate: data.activationRate || null,
        activationTrend: data.activationTrend || [],
        editRate: data.editRate || null,
        sessionFunnel: data.sessionFunnel || null,
        tenantReadiness: data.tenantReadiness || [],
      })
    } catch (err) {
      console.error('Error fetching adoption data:', err)
    } finally {
      setAdoptionChartsLoading(false)
    }
  }

  const fetchWeeklyTrendData = async (location, range = null, month = null) => {
    setWeeklyTrendLoading(true)
    try {
      const params = new URLSearchParams()
      if (range) {
        params.append('start_date', range.start)
        params.append('end_date', range.end)
      } else if (month) {
        params.append('start_month', month.start)
        params.append('end_month', month.end)
      }
      if (location) {
        params.append('location', location)
      }
      const urlSuffix = params.toString() ? `?${params.toString()}` : ''
      const response = await axios.get(`${API_BASE_URL}/api/weekly/trends${urlSuffix}`)
      setWeeklyTrendData(response.data || [])
    } catch (err) {
      console.error('Error fetching weekly trend data:', err)
      setWeeklyTrendData([])
    } finally {
      setWeeklyTrendLoading(false)
    }
  }

  const getStatusBadge = (status) => {
    if (!status) return <span className="status-badge">{status || 'N/A'}</span>
    const statusClass = status.toLowerCase().replace(/\s+/g, '-')
    // Map status values to CSS classes
    const statusMap = {
      'success': 'status-success',
      'signed': 'status-signed',
      'active': 'status-active',
      'resolved': 'status-resolved',
      'completed': 'status-completed',
      'pending': 'status-pending',
      'pending-review': 'status-pending',
      'paused': 'status-paused',
      'in-progress': 'status-in-progress',
      'failed': 'status-failed',
      'open': 'status-open',
      'archived': 'status-archived',
      'closed': 'status-closed',
      'dismissed': 'status-dismissed'
    }
    const cssClass = statusMap[statusClass] || 'status-info'
    return <span className={`status-badge ${cssClass}`}>{status}</span>
  }

  const getRiskMeta = (daysPending) => {
    const days = Number(daysPending)
    if (!Number.isFinite(days)) {
      return { label: 'N/A', className: 'status-info' }
    }
    if (days >= 8) return { label: 'Critical', className: 'status-danger' }
    if (days >= 4) return { label: 'At Risk', className: 'status-warning' }
    if (days >= 2) return { label: 'Attention', className: 'status-warning' }
    return { label: 'On Track', className: 'status-success' }
  }

  const getRiskBadge = (daysPending) => {
    const risk = getRiskMeta(daysPending)
    return <span className={`status-badge ${risk.className}`}>{risk.label}</span>
  }

  const weeklyColumns = [
    { key: 'tenant_id', header: 'Tenant ID' },
    { key: 'app', header: 'App' },
    { key: 'weekly_active_users', header: 'Weekly Active Users' },
    { key: 'total_sessions', header: 'Total Sessions' },
    { key: 'total_duration_minutes', header: 'Total Audio Duration (min)' },
    { key: 'avg_duration_minutes', header: 'Avg Session Duration (min)' }
  ]

  const sections = {
    'audit': {
      title: 'Audit Summary',
      columns: [
        { key: 'date', header: 'Date' },
        { key: 'action', header: 'Action' },
        { key: 'user', header: 'User' },
        { key: 'status', header: 'Status', render: (value) => getStatusBadge(value) }
      ]
    },
    'app-usage': {
      title: 'App Usage Details',
      columns: [
        { key: 'appName', header: 'App Name' },
        { key: 'totalSessions', header: 'Total Sessions' },
        { key: 'uniqueUsers', header: 'Unique Users' },
        { key: 'totalAudioMinutes', header: 'Total Audio (min)' },
        { key: 'lastUsedUtc', header: 'Last Used (UTC)' }
      ]
    },
    'practitioner': {
      title: 'Practitioner Engagement Summary',
      columns: [
        { key: 'practitionerId', header: 'Practitioner ID' },
        { key: 'completedSessions', header: 'Sessions' },
        { key: 'activeDays30d', header: 'Active Days (Last 30 Days)' },
        { key: 'sessionsPerActiveDay', header: 'Sessions per Active Day' },
        { key: 'completionRatio', header: 'Completion Ratio' },
        { key: 'lastActiveUtc', header: 'Last Active (UTC)' }
      ]
    },
    'unsigned': {
      title: 'Unsigned Notes',
      columns: [
        { key: 'noteId', header: 'Note ID' },
        { key: 'practitioner', header: 'Practitioner' },
        { key: 'createdDate', header: 'Created Date' },
        { key: 'daysPending', header: 'Days Pending', render: (value) => {
          const days = Number(value)
          const safeDays = Number.isFinite(days) ? days : 0
          const badgeClass = safeDays > 7
            ? 'priority-badge priority-high'
            : safeDays > 3
              ? 'priority-badge priority-medium'
              : ''
          return (
            <span className={badgeClass}>
              {safeDays} days
            </span>
          )
        }},
        { key: 'oldestPendingDays', header: 'Oldest Pending (days)', render: (value) => {
          if (value === null || value === undefined) return 'N/A'
          return `${value} days`
        }},
      ]
    },
    'weekly': {
      title: 'Weekly Usage Breakdown',
      columns: weeklyColumns
    },
  }

  const section = sections[sectionId]
  if (!section) {
    return (
      <div className="report-section">
        <div className="report-placeholder">
          <div className="placeholder-icon"></div>
          <h2>Report Section</h2>
          <p>Content will be displayed here.</p>
        </div>
      </div>
    )
  }

  const getWeekKey = (item) => (
    item?.week_start ||
    item?.weekStart ||
    item?.week ||
    item?.activity_date ||
    item?.date ||
    null
  )

  const toNumber = (value) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }

  const getDelta = (current, previous) => {
    if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
      return { change: 0, trend: 'neutral' }
    }
    const diff = ((current - previous) / previous) * 100
    if (diff === 0) return { change: 0, trend: 'neutral' }
    return { change: diff, trend: diff > 0 ? 'up' : 'down' }
  }

  const buildWeeklyKpiSummary = (rows) => {
    const safeRows = Array.isArray(rows) ? rows : []
    if (safeRows.length === 0) {
      return {
        current: { users: 0, sessions: 0, duration: 0 },
        deltas: {
          users: { change: 0, trend: 'neutral' },
          sessions: { change: 0, trend: 'neutral' },
          duration: { change: 0, trend: 'neutral' }
        }
      }
    }

    const toTime = (value) => {
      if (!value) return 0
      const text = String(value)
      const normalized = text.includes(' ') && !text.includes('T')
        ? text.replace(' ', 'T')
        : text
      const time = new Date(normalized).getTime()
      return Number.isNaN(time) ? 0 : time
    }

    const sorted = [...safeRows].sort((a, b) => {
      const aTime = toTime(getWeekKey(a))
      const bTime = toTime(getWeekKey(b))
      return aTime - bTime
    })

    const current = sorted[sorted.length - 1]
    const previous = sorted.length > 1 ? sorted[sorted.length - 2] : null

    const currentUsers = toNumber(current?.users)
    const currentSessions = toNumber(current?.total_sessions ?? current?.totalSessions)
    const currentDuration = toNumber(current?.total_duration_minutes ?? current?.totalDurationInMinutes)

    const prevUsers = toNumber(previous?.users)
    const prevSessions = toNumber(previous?.total_sessions ?? previous?.totalSessions)
    const prevDuration = toNumber(previous?.total_duration_minutes ?? previous?.totalDurationInMinutes)

    return {
      current: {
        users: currentUsers,
        sessions: currentSessions,
        duration: currentDuration
      },
      deltas: {
        users: getDelta(currentUsers, prevUsers),
        sessions: getDelta(currentSessions, prevSessions),
        duration: getDelta(currentDuration, prevDuration)
      }
    }
  }

  const buildUnsignedSummary = (notes) => {
    const safeNotes = Array.isArray(notes) ? notes : []
    if (safeNotes.length === 0) {
      return {
        tableData: safeNotes,
        metrics: { total: 0, over3: 0, over7: 0 }
      }
    }

    const oldestByPractitioner = safeNotes.reduce((acc, item) => {
      const practitionerKey = item?.practitioner !== undefined && item?.practitioner !== null
        ? String(item.practitioner)
        : ''
      const daysValue = Number(item?.daysPending)
      const safeDays = Number.isFinite(daysValue) ? daysValue : 0
      acc[practitionerKey] = Math.max(acc[practitionerKey] || 0, safeDays)
      return acc
    }, {})

    let over3 = 0
    let over7 = 0
    const tableData = safeNotes.map(item => {
      const practitionerKey = item?.practitioner !== undefined && item?.practitioner !== null
        ? String(item.practitioner)
        : ''
      const daysValue = Number(item?.daysPending)
      const safeDays = Number.isFinite(daysValue) ? daysValue : 0
      if (safeDays > 3) over3 += 1
      if (safeDays > 7) over7 += 1
      const riskMeta = getRiskMeta(safeDays)

      return {
        ...item,
        daysPending: safeDays,
        oldestPendingDays: oldestByPractitioner[practitionerKey] ?? safeDays,
        riskLevel: riskMeta.label
      }
    })

    return {
      tableData,
      metrics: {
        total: tableData.length,
        over3,
        over7
      }
    }
  }

  const weeklySummary = sectionId === 'weekly' ? buildWeeklyKpiSummary(weeklyTrendData) : null
  const weeklyScopeLabel = tenantLocation && tenantLocation !== 'all'
    ? 'Showing weekly metrics for selected tenant'
    : 'Showing weekly metrics across all tenants'

  const unsignedSummary = sectionId === 'unsigned' ? buildUnsignedSummary(data) : null
  const unsignedTableData = unsignedSummary ? unsignedSummary.tableData : data

  const renderCharts = () => {
    const filterInfo = activeFilters ? {
      practitioner: activeFilters.practitioner,
      program: activeFilters.program,
      location: activeFilters.location
    } : null
    
    switch (sectionId) {
      case 'audit':
        return (
          <>
            {/* Info Banner */}
            <div className="audit-info-banner">
              Audit Trail shows system activity, not adoption metrics. All timestamps are in UTC.
            </div>

            {/* Charts Grid */}
            <div className="charts-grid-section">
              <AuditStatusChart data={data} filterInfo={filterInfo} />
              <TopPractitionersChart data={topPractitionersData} />
              <ActionTypeDistributionChart data={data} filterInfo={filterInfo} />
            </div>

            {/* User Status Summary Table - ABOVE raw table */}
            <UserStatusSummaryTable
              data={userStatusData}
              loading={userStatusLoading}
              onUserClick={handleUserClick}
              selectedUser={selectedUserFilter}
              onClearFilter={handleClearUserFilter}
            />
          </>
        )
      case 'app-usage':
        return (
          <>
            {/* App Usage Summary Tiles */}
            {appUsageSummary && (
              <div className="app-usage-metrics-row">
                <MetricCard metric={{
                  label: 'Total Apps Used',
                  value: appUsageSummary.total_apps_used || 0,
                  change: 0,
                  trend: 'neutral',
                  helper: 'Count of distinct applications used to access BVS'
                }} />
                <MetricCard metric={{
                  label: 'Most Used App',
                  value: appUsageSummary.most_used_app || 'N/A',
                  change: 0,
                  trend: 'neutral',
                  subtext: `${appUsageSummary.most_used_app_sessions || 0} sessions`,
                  helper: 'The application with the highest session count'
                }} />
                <MetricCard metric={{
                  label: 'Top App Usage %',
                  value: appUsageSummary.top_app_percentage || 0,
                  unit: '%',
                  change: 0,
                  trend: 'neutral',
                  helper: 'Percentage of total sessions from the most used app'
                }} />
              </div>
            )}
            <div className="charts-grid-section">
              <AppUsageChart data={data} filterInfo={filterInfo} />
            </div>

            {/* Adoption Quality Section */}
            <h3 className="section-divider-heading">Adoption Quality</h3>
            <div className="adoption-metrics-row">
              {adoptionData.activationRate && (
                <MetricCard metric={{
                  label: 'Activation Rate',
                  value: adoptionData.activationRate.activation_rate || 0,
                  unit: '%',
                  change: adoptionData.activationRate.change || 0,
                  trend: adoptionData.activationRate.trend || 'neutral',
                  subtext: `${adoptionData.activationRate.users_finalized || 0} of ${adoptionData.activationRate.users_started || 0} users completed a session`,
                  helper: 'Of users who started a session this week, what % finalized at least one. Measures end-to-end workflow success per user.'
                }} />
              )}
              {adoptionData.editRate && (
                <MetricCard metric={{
                  label: 'Note Edit Rate',
                  value: adoptionData.editRate.edit_rate || 0,
                  unit: '%',
                  change: 0,
                  trend: 'neutral',
                  subtext: `${adoptionData.editRate.edited_count || 0} of ${adoptionData.editRate.finalized_count || 0} finalized notes edited`,
                  helper: 'Percentage of finalized sessions where the practitioner edited the AI-generated summary. Indicates engagement depth with AI output.'
                }} />
              )}
              {adoptionData.sessionFunnel && (
                <MetricCard metric={{
                  label: 'Funnel Completion',
                  value: adoptionData.sessionFunnel.completion_rate || 0,
                  unit: '%',
                  change: 0,
                  trend: 'neutral',
                  subtext: `${adoptionData.sessionFunnel.sessions_finalized || 0} of ${adoptionData.sessionFunnel.sessions_created || 0} sessions finalized`,
                  helper: 'Percentage of created sessions that reached FINALIZED status. Shows overall workflow completion health.'
                }} />
              )}
            </div>
            <div className="charts-grid-section">
              {adoptionChartsLoading ? (
                <SkeletonLoader type="chart" count={2} />
              ) : (
                <>
                  <SessionFunnelChart data={adoptionData.sessionFunnel} />
                  <ActivationTrendChart data={adoptionData.activationTrend} />
                </>
              )}
            </div>
            <TenantAdoptionTable
              data={adoptionData.tenantReadiness}
              loading={adoptionChartsLoading}
            />
          </>
        )
      case 'practitioner':
        return (
          <div className="charts-grid-section">
            {practitionerChartLoading ? (
              <SkeletonLoader type="chart" count={1} />
            ) : (
              <PractitionerSessionsChart data={practitionerChartData} />
            )}
          </div>
        )
      case 'unsigned':
        return (
          <>
            {unsignedSummary?.metrics && (
              <div className="app-usage-metrics-row">
                <MetricCard metric={{
                  label: 'Total Unsigned Notes',
                  value: unsignedSummary.metrics.total,
                  change: 0,
                  trend: 'neutral',
                  helper: 'Total unsigned notes for the selected tenant'
                }} />
                <MetricCard metric={{
                  label: 'Notes > 3 Days',
                  value: unsignedSummary.metrics.over3,
                  change: 0,
                  trend: 'neutral',
                  helper: 'Unsigned notes pending more than 3 days'
                }} />
                <MetricCard metric={{
                  label: 'Notes > 7 Days',
                  value: unsignedSummary.metrics.over7,
                  change: 0,
                  trend: 'neutral',
                  helper: 'Unsigned notes pending more than 7 days'
                }} />
              </div>
            )}
            <div className="charts-grid-section">
              <UnsignedNotesTrendChart data={unsignedTableData} filterInfo={filterInfo} />
              <UnsignedNotesByPractitionerChart data={unsignedTableData} filterInfo={filterInfo} />
            </div>
          </>
        )
      case 'weekly':
        return (
          <>
            {weeklyScopeLabel && (
              <div className="reports-info-banner">
                {weeklyScopeLabel}
              </div>
            )}
            {weeklySummary && (
              <>
                <div className="card-subtitle">Weeks start Monday (Mon–Sun)</div>
                <div className="app-usage-metrics-row">
                  <MetricCard metric={{
                    label: 'Weekly Transcribing Users',
                    value: weeklySummary.current.users,
                    change: weeklySummary.deltas.users.change,
                    trend: weeklySummary.deltas.users.trend,
                    helper: 'Active users in the most recent week'
                  }} />
                  <MetricCard metric={{
                    label: 'Total Sessions (This Week)',
                    value: weeklySummary.current.sessions,
                    change: weeklySummary.deltas.sessions.change,
                    trend: weeklySummary.deltas.sessions.trend,
                    helper: 'Total sessions in the most recent week'
                  }} />
                  <MetricCard metric={{
                    label: 'Total Audio Minutes (This Week)',
                    value: weeklySummary.current.duration,
                    unit: 'min',
                    precision: 1,
                    change: weeklySummary.deltas.duration.change,
                    trend: weeklySummary.deltas.duration.trend,
                    helper: 'Total audio minutes in the most recent week'
                  }} />
                </div>
              </>
            )}
            <div className="charts-grid-section">
              {weeklyTrendLoading ? (
                <SkeletonLoader type="chart" count={1} />
              ) : (
                <WeeklyUserTrendsChart data={weeklyTrendData} />
              )}
            </div>
          </>
        )
      default:
        return null
    }
  }

  // Determine number of chart skeletons based on section
  const getChartSkeletonCount = () => {
    switch (sectionId) {
      case 'audit':
        return 3
      case 'unsigned':
        return 2
      case 'app-usage':
        return 3
      case 'weekly':
        return 1
      default:
        return 1
    }
  }

  // Filter raw data for audit section when a user is selected
  const getFilteredData = () => {
    if (sectionId === 'audit' && selectedUserFilter && data) {
      return data.filter(row => row.user === selectedUserFilter)
    }
    if (sectionId === 'unsigned') {
      return unsignedTableData || []
    }
    if (sectionId === 'weekly') {
      const rows = Array.isArray(data) ? [...data] : []
      return rows.sort((a, b) => {
        const aValue = Number(a?.total_duration_minutes) || 0
        const bValue = Number(b?.total_duration_minutes) || 0
        return bValue - aValue
      })
    }
    return data
  }

  const filteredData = getFilteredData()

  // Render the data table (collapsible for audit section, expandable for delivery)
  const renderDataTable = () => {
    if (sectionId === 'audit') {
      return (
        <div className="collapsible-section">
          <button
            className="collapsible-header"
            onClick={() => setIsRawTableExpanded(!isRawTableExpanded)}
          >
            <span className="chevron">{isRawTableExpanded ? '▼' : '▶'}</span>
            <span>Audit Summary (Raw Events)</span>
            <span className="record-count">{filteredData?.length || 0} records</span>
          </button>
          {isRawTableExpanded && (
            <div className="collapsible-content">
              <DataTable
                title={section.title}
                columns={section.columns}
                data={filteredData}
                loading={loading}
              />
            </div>
          )}
        </div>
      )
    }

    // Use ExpandableReportsTable for weekly reports section
    if (sectionId === 'weekly') {
      return (
        <ExpandableReportsTable
          reports={filteredData}
          loading={loading}
          tenantFilter={activeFilters?.location}
          dateRange={activeFilters?.dateRange}
          monthRange={activeFilters?.monthRange}
        />
      )
    }

    // Use PractitionerEngagementTable for practitioner section
    if (sectionId === 'practitioner') {
      return (
        <PractitionerEngagementTable
          data={filteredData}
          loading={loading}
          onRowClick={handlePractitionerClick}
          selectedPractitioner={null}
          onClearFilter={() => {}}
        />
      )
    }

    return (
      <DataTable
        title={section.title}
        subtitle={sectionId === 'weekly' ? 'Breakdown by Tenant and App (Weekly)' : undefined}
        columns={section.columns}
        data={filteredData}
        loading={loading}
      />
    )
  }

  try {
    return (
      <div className="report-section">
        {loading ? (
          <div className="charts-grid-section">
            <SkeletonLoader type="chart" count={getChartSkeletonCount()} />
          </div>
        ) : (
          (data && data.length > 0 || sectionId === 'app-usage' || sectionId === 'weekly') && renderCharts()
        )}
        {renderDataTable()}
      </div>
    )
  } catch (error) {
    console.error('Error rendering report section:', error)
    return (
      <div className="report-section">
        <div className="data-table-card">
          <h2>{section.title}</h2>
          <div className="no-data">Error loading data. Please try refreshing.</div>
        </div>
      </div>
    )
  }
}

export default ReportSection
