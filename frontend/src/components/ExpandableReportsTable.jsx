import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { downloadCsv } from './SectionCharts'
import './ExpandableReportsTable.css'
import { API_BASE_URL } from '../config.js'

// Helper to generate data context text based on scope and tenant filter
const getDataContext = (scope, tenantFilter) => {
  if (scope === 'global') {
    // GLOBAL reports ALWAYS aggregate across all tenants - never filtered
    return 'Showing global metrics across all tenants'
  }
  // tenant scope
  if (!tenantFilter) {
    return null // Will show empty state instead
  }
  return `Showing tenant-level metrics for: ${tenantFilter}`
}

// Helper to filter metrics based on scope
const getDisplayMetrics = (metrics, scope) => {
  if (scope === 'global') {
    // For GLOBAL reports, don't show Tenant ID as a metric
    return metrics.filter(m => m.key !== 'tenant_id')
  }
  // For TENANT reports, always show Tenant ID
  return metrics
}

// MetricsChips component - displays metric chips with values and inline expansion
const MetricsChips = ({ metrics, values, expanded, onToggle, loading, scope }) => {
  // Filter metrics based on scope
  const displayMetrics = getDisplayMetrics(metrics, scope)
  if (!displayMetrics || displayMetrics.length === 0) return null

  const visibleCount = 3
  const visible = displayMetrics.slice(0, visibleCount)
  const hidden = displayMetrics.slice(visibleCount)
  const hasMore = hidden.length > 0

  const formatValue = (metric) => {
    if (loading) return 'Loading...'
    const val = values?.[metric.key]
    if (val === undefined || val === null) return '-'
    if (metric.unit) return `${val} ${metric.unit}`
    return String(val)
  }

  return (
    <div className="metrics-chips">
      {visible.map((metric, idx) => (
        <span key={idx} className="metric-chip">
          {metric.label}: <strong>{formatValue(metric)}</strong>
        </span>
      ))}
      {hasMore && !expanded && (
        <button
          className="metrics-expand-btn"
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          +{hidden.length} more metric{hidden.length > 1 ? 's' : ''}
        </button>
      )}
      {hasMore && expanded && hidden.map((metric, idx) => (
        <span key={`hidden-${idx}`} className="metric-chip">
          {metric.label}: <strong>{formatValue(metric)}</strong>
        </span>
      ))}
      {hasMore && expanded && (
        <button
          className="metrics-expand-btn"
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          Show less
        </button>
      )}
    </div>
  )
}

// Report configurations with metadata
const REPORT_CONFIGS = {
  'Weekly Usage Summary': {
    id: 'weekly-usage',
    scope: 'global',
    description: 'Weekly summary of Bells Virtual Scribe usage across all tenants, broken down by app.',
    metrics: [
      { key: 'weekly_active_users', label: 'Weekly Active Users' },
      { key: 'all_time_unique_users', label: 'All-time Unique Users' },
      { key: 'total_sessions', label: 'Total Sessions' },
      { key: 'total_audio_minutes', label: 'Total Audio Minutes', unit: 'min' },
      { key: 'app_usage_breakdown', label: 'App Usage Breakdown' }
    ],
    endpoint: '/api/weekly/trends',
    previewColumns: [
      { key: 'app', header: 'App' },
      { key: 'weekly_active_users', header: 'Weekly Active Users' },
      { key: 'total_sessions', header: 'Total Sessions' },
      { key: 'total_duration_minutes', header: 'Total Duration (minutes)' }
    ],
    csvHeaders: ['App', 'Weekly Active Users', 'Total Sessions', 'Total Duration (minutes)'],
    csvMapper: (row) => ({
      'App': row.app || 'Unknown',
      'Weekly Active Users': row.weekly_active_users || 0,
      'Total Sessions': row.total_sessions || 0,
      'Total Duration (minutes)': row.total_duration_minutes || 0
    }),
    csvFilename: 'weekly_usage_by_app'
  },
  'Tenant Activity Report': {
    id: 'tenant-activity',
    scope: 'tenant',
    description: 'Weekly tenant-level usage metrics for Bells Virtual Scribe.',
    metrics: [
      { key: 'tenant_id', label: 'Tenant ID' },
      { key: 'weekly_active_users', label: 'Weekly Active Users' },
      { key: 'all_time_unique_users', label: 'All-time Unique Users' },
      { key: 'total_sessions', label: 'Total Sessions' },
      { key: 'total_audio_minutes', label: 'Total Audio Minutes', unit: 'min' },
      { key: 'app_usage_summary', label: 'App Usage Summary' }
    ],
    endpoint: '/api/weekly/summary',
    previewColumns: [
      { key: 'tenant_id', header: 'Tenant ID' },
      { key: 'user_id', header: 'User ID' },
      { key: 'app', header: 'App' },
      { key: 'total_sessions', header: 'Sessions' },
      { key: 'total_duration_minutes', header: 'Duration (minutes)' }
    ],
    csvHeaders: ['Tenant ID', 'User ID', 'App', 'Sessions', 'Duration (minutes)'],
    csvMapper: (row) => ({
      'Tenant ID': row.tenant_id || '',
      'User ID': row.user_id || '',
      'App': row.app || '',
      'Sessions': row.total_sessions || 0,
      'Duration (minutes)': row.total_duration_minutes || 0
    }),
    csvFilename: 'tenant_activity_report'
  },
  'BVS Sessions by App': {
    id: 'sessions-by-app',
    scope: 'global',
    description: 'Weekly session counts by app and tenant across all organizations.',
    metrics: [
      { key: 'total_rows', label: 'Total Rows' }
    ],
    endpoint: '/api/sessions-by-app',
    previewColumns: [
      { key: 'year', header: 'Year' },
      { key: 'week', header: 'Week' },
      { key: 'tenant_id', header: 'Tenant ID' },
      { key: 'app', header: 'App' },
      { key: 'total_sessions', header: 'Total Sessions' }
    ],
    csvHeaders: ['Year', 'Week', 'Tenant ID', 'App', 'Total Sessions'],
    csvMapper: (row) => ({
      'Year': row.year || '',
      'Week': row.week || '',
      'Tenant ID': row.tenant_id || '',
      'App': row.app || 'Unknown',
      'Total Sessions': row.total_sessions || 0
    }),
    csvFilename: 'bvs_sessions_by_app',
    hasAppFilter: true
  }
}

function ExpandableReportsTable({ reports, loading, tenantFilter, dateRange, monthRange }) {
  const [expandedReport, setExpandedReport] = useState(null)
  const [previewData, setPreviewData] = useState({})
  const [previewLoading, setPreviewLoading] = useState(false)
  const [metricsData, setMetricsData] = useState({})
  const [metricsLoading, setMetricsLoading] = useState(false)
  const [expandedMetricsRow, setExpandedMetricsRow] = useState({})
  const [appFilter, setAppFilter] = useState('')
  const [allAppOptions, setAllAppOptions] = useState([])

  // Fetch aggregated metrics for reports when tenant/date changes
  // Uses consolidated endpoint (single Athena query per report type)
  useEffect(() => {
    const fetchReportMetrics = async () => {
      setMetricsLoading(true)
      try {
        // Build query params
        let dateParams = ''
        if (dateRange?.start && dateRange?.end) {
          dateParams = `&start_date=${dateRange.start}&end_date=${dateRange.end}`
        } else if (monthRange?.start && monthRange?.end) {
          dateParams = `&start_month=${monthRange.start}&end_month=${monthRange.end}`
        }

        // GLOBAL report: NEVER pass tenant filter - always aggregate all tenants
        const weeklyRes = await axios.get(
          `${API_BASE_URL}/api/reports-consolidated?report_type=weekly-usage${dateParams}`
        )

        const newMetricsData = {
          'Weekly Usage Summary': weeklyRes.data?.reportMetrics || {}
        }

        // Cache preview data from consolidated response (per-app breakdown)
        const newPreviewData = {}
        if (weeklyRes.data?.appUsageTrends) {
          newPreviewData['Weekly Usage Summary'] = weeklyRes.data.appUsageTrends
        }

        // Only fetch TENANT report metrics if tenant is selected
        if (tenantFilter) {
          const tenantRes = await axios.get(
            `${API_BASE_URL}/api/reports-consolidated?report_type=tenant-activity&location=${tenantFilter}${dateParams}`
          )
          newMetricsData['Tenant Activity Report'] = tenantRes.data?.reportMetrics || {}
          if (tenantRes.data?.tenantSummary) {
            newPreviewData['Tenant Activity Report'] = tenantRes.data.tenantSummary
          }
        }

        // Fetch BVS Sessions by App (global, no tenant filter)
        try {
          const sessionsRes = await axios.get(
            `${API_BASE_URL}/api/sessions-by-app${dateParams ? '?' + dateParams.substring(1) : ''}`
          )
          const sessionsData = sessionsRes.data || []
          newPreviewData['BVS Sessions by App'] = sessionsData
          newMetricsData['BVS Sessions by App'] = { total_rows: sessionsData.length }
          setAllAppOptions([...new Set(sessionsData.map(r => r.app).filter(Boolean))].sort())
        } catch (err) {
          console.error('Error fetching sessions by app:', err)
        }

        setMetricsData(newMetricsData)
        // Pre-populate preview data from consolidated response
        setPreviewData(prev => ({ ...prev, ...newPreviewData }))
      } catch (error) {
        console.error('Error fetching report metrics:', error)
        setMetricsData({})
      } finally {
        setMetricsLoading(false)
      }
    }

    fetchReportMetrics()
  }, [tenantFilter, dateRange?.start, dateRange?.end, monthRange?.start, monthRange?.end])

  // Fetch preview data when a report is expanded
  // GLOBAL reports can fetch without tenant, TENANT reports require tenant
  useEffect(() => {
    if (!expandedReport) {
      return
    }

    const config = REPORT_CONFIGS[expandedReport]
    if (!config) return

    // TENANT scope reports require tenant selection
    if (config.scope === 'tenant' && !tenantFilter) {
      setPreviewData(prev => ({
        ...prev,
        [expandedReport]: []
      }))
      return
    }

    const fetchPreviewData = async () => {
      // Skip fetch if data already pre-populated from consolidated response
      if (previewData[expandedReport] && previewData[expandedReport].length > 0) {
        return
      }

      setPreviewLoading(true)
      try {
        // Build query params: location + date range
        const params = new URLSearchParams()
        if (config.scope === 'tenant' && tenantFilter) {
          params.set('location', tenantFilter)
        }
        if (dateRange?.start && dateRange?.end) {
          params.set('start_date', dateRange.start)
          params.set('end_date', dateRange.end)
        } else if (monthRange?.start && monthRange?.end) {
          params.set('start_month', monthRange.start)
          params.set('end_month', monthRange.end)
        }
        const queryString = params.toString()
        const url = `${API_BASE_URL}${config.endpoint}${queryString ? '?' + queryString : ''}`
        const response = await axios.get(url)
        setPreviewData(prev => ({
          ...prev,
          [expandedReport]: response.data || []
        }))
      } catch (error) {
        console.error('Error fetching preview data:', error)
        setPreviewData(prev => ({
          ...prev,
          [expandedReport]: []
        }))
      } finally {
        setPreviewLoading(false)
      }
    }

    // Fetch preview data (refetch when filters change, skip if pre-populated)
    fetchPreviewData()
  }, [expandedReport, tenantFilter, dateRange?.start, dateRange?.end, monthRange?.start, monthRange?.end])

  const handleRowClick = (reportName) => {
    setExpandedReport(expandedReport === reportName ? null : reportName)
  }

  const handleDownload = (reportName) => {
    const config = REPORT_CONFIGS[reportName]
    if (!config) return

    const data = previewData[reportName] || []
    if (data.length === 0) return

    const rows = data.map(config.csvMapper)
    const today = new Date().toISOString().split('T')[0]
    downloadCsv(`${config.csvFilename}_${today}.csv`, config.csvHeaders, rows)
  }

  const getStatusBadge = (status) => {
    if (!status) return <span className="status-badge">{status || 'N/A'}</span>
    const statusClass = status.toLowerCase().replace(/\s+/g, '-')
    const statusMap = {
      'active': 'status-active',
      'paused': 'status-paused',
      'failed': 'status-failed',
      'inactive': 'status-inactive'
    }
    const cssClass = statusMap[statusClass] || 'status-info'
    return <span className={`status-badge ${cssClass}`}>{status}</span>
  }

  const renderPreviewTable = (reportName) => {
    const config = REPORT_CONFIGS[reportName]
    if (!config) return null

    const data = previewData[reportName] || []

    if (previewLoading) {
      return (
        <div className="preview-loading">
          <div className="loading-spinner"></div>
          <span>Loading preview data...</span>
        </div>
      )
    }

    // TENANT scope reports require tenant selection
    if (config.scope === 'tenant' && !tenantFilter) {
      return (
        <div className="preview-empty">
          Select a tenant to view report data.
        </div>
      )
    }

    if (data.length === 0) {
      const contextMsg = config.scope === 'global' && !tenantFilter
        ? 'No data available across all tenants.'
        : 'No data available for the selected tenant.'
      return (
        <div className="preview-empty">
          {contextMsg}
        </div>
      )
    }

    // Limit preview to 10 rows
    const previewRows = data.slice(0, 10)

    return (
      <table>
        <thead>
          <tr>
            {config.previewColumns.map(col => (
              <th key={col.key}>{col.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {previewRows.map((row, idx) => (
            <tr key={idx}>
              {config.previewColumns.map(col => (
                <td key={col.key}>
                  {col.key === 'activity_date' && row[col.key]
                    ? String(row[col.key]).split('T')[0]
                    : row[col.key] ?? '-'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const renderExpandedPanel = (reportName) => {
    const config = REPORT_CONFIGS[reportName]
    if (!config) return null

    const data = previewData[reportName] || []
    const dataContext = getDataContext(config.scope, tenantFilter)
    const displayMetrics = getDisplayMetrics(config.metrics, config.scope)

    // Show empty state for TENANT reports with no tenant selected
    if (config.scope === 'tenant' && !tenantFilter) {
      return (
        <div className="report-detail-panel">
          <div className="report-description">
            {config.description}
          </div>
          <div className="tenant-required-empty-state">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
              <polyline points="17 21 17 13 7 13 7 21"/>
              <polyline points="7 3 7 8 15 8"/>
            </svg>
            <h4>Tenant Selection Required</h4>
            <p>This report requires a tenant to be selected. Please choose a tenant from the filter above to view tenant-level metrics.</p>
          </div>
        </div>
      )
    }

    return (
      <div className="report-detail-panel">
        <div className="report-description">
          {config.description}
        </div>

        {/* Info banner for GLOBAL reports when tenant is selected */}
        {config.scope === 'global' && tenantFilter && (
          <div className="global-scope-info-banner">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10"/>
              <line x1="12" y1="16" x2="12" y2="12"/>
              <line x1="12" y1="8" x2="12.01" y2="8"/>
            </svg>
            <span>Tenant filter does not apply to Global reports. Data shown is aggregated across all tenants.</span>
          </div>
        )}

        {/* Data context line */}
        {dataContext && (
          <div className="report-data-context">
            {dataContext}
          </div>
        )}

        <div className="report-metrics-list">
          <h4>Metrics Included:</h4>
          <ul>
            {displayMetrics.map((metric, idx) => {
              const value = metricsData[reportName]?.[metric.key]
              const displayValue = metricsLoading
                ? 'Loading...'
                : value !== undefined && value !== null
                  ? (metric.unit ? `${value} ${metric.unit}` : value)
                  : '-'
              return (
                <li key={idx}>
                  {metric.label}: <strong>{displayValue}</strong>
                </li>
              )
            })}
          </ul>
        </div>

        <div className="report-preview-table">
          <div className="preview-header">
            <h4>Preview {data.length > 10 ? `(showing 10 of ${data.length} rows)` : ''}</h4>
            {config.hasAppFilter && (
              <div className="app-filter-dropdown">
                <label>Filter by App:</label>
                <select
                  value={appFilter}
                  onChange={(e) => {
                    const val = e.target.value
                    setAppFilter(val)
                    // Re-fetch with app filter
                    const fetchFiltered = async () => {
                      setPreviewLoading(true)
                      try {
                        const params = new URLSearchParams()
                        if (dateRange?.start && dateRange?.end) {
                          params.set('start_date', dateRange.start)
                          params.set('end_date', dateRange.end)
                        } else if (monthRange?.start && monthRange?.end) {
                          params.set('start_month', monthRange.start)
                          params.set('end_month', monthRange.end)
                        }
                        if (val) params.set('app', val)
                        const qs = params.toString()
                        const res = await axios.get(`${API_BASE_URL}/api/sessions-by-app${qs ? '?' + qs : ''}`)
                        const filtered = res.data || []
                        setPreviewData(prev => ({ ...prev, [reportName]: filtered }))
                        setMetricsData(prev => ({ ...prev, [reportName]: { total_rows: filtered.length } }))
                      } catch (err) {
                        console.error('Error fetching filtered sessions:', err)
                      } finally {
                        setPreviewLoading(false)
                      }
                    }
                    fetchFiltered()
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <option value="">All Apps</option>
                  {allAppOptions.map(app => (
                    <option key={app} value={app}>{app}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          {renderPreviewTable(reportName)}
        </div>

        <div className="report-actions">
          <button
            className="download-csv-btn"
            onClick={(e) => {
              e.stopPropagation()
              handleDownload(reportName)
            }}
            disabled={config.scope === 'tenant' && (!tenantFilter || data.length === 0)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Download CSV
          </button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="expandable-reports-table">
        <div className="reports-loading">Loading reports...</div>
      </div>
    )
  }

  if (!reports || reports.length === 0) {
    return (
      <div className="expandable-reports-table">
        <div className="reports-empty">No reports available.</div>
      </div>
    )
  }

  return (
    <div className="expandable-reports-table">
      {/* Table Header */}
      <div className="report-header-row">
        <div className="col-chevron"></div>
        <div className="col-name">Report Name</div>
        <div className="col-scope">Scope</div>
        <div className="col-metrics">Metrics Included</div>
        <div className="col-frequency">Frequency</div>
        <div className="col-next">Next Delivery</div>
        <div className="col-last">Last Generated</div>
        <div className="col-status">Status</div>
      </div>

      {/* Report Rows */}
      {reports.map((report, idx) => {
        const isExpanded = expandedReport === report.reportName
        const config = REPORT_CONFIGS[report.reportName]

        return (
          <React.Fragment key={idx}>
            <div
              className={`report-row ${isExpanded ? 'expanded' : ''} ${config ? 'expandable' : ''} ${config && config.scope === 'tenant' && !tenantFilter ? 'report-row-blocked' : ''}`}
              onClick={() => config && !(config.scope === 'tenant' && !tenantFilter) && handleRowClick(report.reportName)}
              title={config ? 'Click to view details & download CSV' : undefined}
            >
              <div className="col-chevron">
                {config && (
                  <span className="chevron">{isExpanded ? '▼' : '▶'}</span>
                )}
              </div>
              <div className="col-name">{report.reportName}</div>
              <div className="col-scope">
                {config && (
                  <span className={`scope-badge scope-${config.scope}`}>
                    {config.scope === 'global' ? 'GLOBAL' : (tenantFilter || 'TENANT')}
                  </span>
                )}
              </div>
              <div className="col-metrics">
                {config ? (
                  <MetricsChips
                    metrics={config.metrics}
                    values={metricsData[report.reportName]}
                    expanded={expandedMetricsRow[report.reportName]}
                    onToggle={() => setExpandedMetricsRow(prev => ({
                      ...prev,
                      [report.reportName]: !prev[report.reportName]
                    }))}
                    loading={metricsLoading}
                    scope={config.scope}
                  />
                ) : (
                  report.metricsIncluded
                )}
              </div>
              <div className="col-frequency">{report.frequency}</div>
              <div className="col-next">{report.nextDelivery}</div>
              <div className="col-last">{report.lastGenerated}</div>
              <div className="col-status">{getStatusBadge(report.status)}</div>
            </div>

            {isExpanded && renderExpandedPanel(report.reportName)}
          </React.Fragment>
        )
      })}
    </div>
  )
}

export default ExpandableReportsTable
