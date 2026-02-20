import React from 'react'
import { useState } from 'react'
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts'
import { getChartColor, formatTooltipValue } from '../utils/chartUtils'
import './ChartCard.css'

export const downloadCsv = (filename, headers, rows) => {
  if (!rows || rows.length === 0) return
  const headerLine = headers.map((h) => `"${h}"`).join(',')
  const rowLines = rows.map((row) =>
    headers.map((header) => {
      const value = row[header] ?? ''
      const escaped = String(value).replace(/"/g, '""')
      return `"${escaped}"`
    }).join(',')
  )
  const csv = [headerLine, ...rowLines].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

// Helper function to truncate long IDs (UUIDs, practitioner IDs) with collision detection
const truncateId = (id, maxLength = 8, existingKeys = null) => {
  if (!id) return 'Unknown'
  const str = String(id)
  let truncated

  // If it looks like a UUID or long ID, truncate it
  if (str.length > maxLength && (str.includes('-') || /^\d+$/.test(str))) {
    truncated = str.substring(0, maxLength)
  } else if (str.includes(' ')) {
    // For names with spaces, get last name
    truncated = str.split(' ').slice(-1)[0]
  } else if (str.length > maxLength) {
    // If it's just a long string, truncate
    truncated = str.substring(0, maxLength)
  } else {
    truncated = str
  }

  // Handle collisions if existingKeys set is provided
  if (existingKeys) {
    let result = truncated
    let counter = 1
    while (existingKeys.has(result)) {
      const suffix = `_${counter}`
      result = truncated.substring(0, maxLength - suffix.length) + suffix
      counter++
    }
    existingKeys.add(result)
    return result
  }

  return truncated
}

// Audit Summary Charts
export function AuditStatusChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Status Distribution</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const statusCounts = data.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1
    return acc
  }, {})

  const chartData = Object.entries(statusCounts).map(([name, value]) => ({ name, value }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Status Distribution</h3>
        <span className="chart-subtitle">Current workflow status for selected tenant(s)</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
            outerRadius={100}
            fill={getChartColor(0)}
            dataKey="value"
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getChartColor(index)} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

// TopPractitionersChart - Simple horizontal bar chart showing top practitioners by action count
export function TopPractitionersChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Top Practitioners by Action Count</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  // Data already sorted by action_count DESC from backend
  const chartData = data.slice(0, 10).map(item => ({
    name: truncateId(item.user_id, 8),
    actions: item.action_count || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Top Practitioners by Action Count</h3>
        <span className="chart-subtitle">{data.length} practitioners</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis type="number" />
          <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
          <Tooltip cursor={false} />
          <Bar dataKey="actions" fill="#3498db" name="Actions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Practitioner Sessions Comparison - Horizontal bar chart for practitioner tile
export function PractitionerSessionsChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Practitioner Sessions Comparison</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  // Data already sorted by completedSessions DESC from backend
  const chartData = data.slice(0, 10).map(item => ({
    name: truncateId(item.practitionerId, 8),
    sessions: item.completedSessions || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Practitioner Sessions Comparison</h3>
        <span className="chart-subtitle">Completed transcription sessions per practitioner (selected tenant)</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis type="number" />
          <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
          <Tooltip cursor={false} />
          <Bar dataKey="sessions" fill={getChartColor(0)} name="Completed Sessions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Legacy AuditActionChart - kept for backward compatibility but deprecated
export function AuditActionChart({ data }) {
  // Redirect to TopPractitionersChart logic for simpler view
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Action Types</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  // Group by practitioner and count total actions
  const practitionerCounts = data.reduce((acc, item) => {
    const practitioner = item.user || item.practitioner || 'Unknown'
    acc[practitioner] = (acc[practitioner] || 0) + 1
    return acc
  }, {})

  const chartData = Object.entries(practitionerCounts)
    .map(([name, count]) => ({
      name: truncateId(name, 8),
      actions: count
    }))
    .sort((a, b) => b.actions - a.actions)
    .slice(0, 10)

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Top Practitioners by Action Count</h3>
        <span className="chart-subtitle">{data.length} total actions</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis type="number" />
          <YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
          <Tooltip cursor={false} />
          <Bar dataKey="actions" fill="#3498db" name="Actions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Action Type Distribution Chart (moved from Patient Access)
export function ActionTypeDistributionChart({ data }) {
  if (!data || data.length === 0) return null

  const typeCounts = data.reduce((acc, item) => {
    const actionType = item.action || item.accessType || 'Unknown'
    acc[actionType] = (acc[actionType] || 0) + 1
    return acc
  }, {})

  const chartData = Object.entries(typeCounts).map(([name, value]) => ({ name, value }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Action Type Distribution</h3>
        <span className="chart-subtitle">Distribution of audit actions (Session Transcribed = core activity)</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
            outerRadius={100}
            fill={getChartColor(0)}
            dataKey="value"
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getChartColor(index)} />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

// App Usage Chart - Shows which applications are used to access BVS
export function AppUsageChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Bells Virtual Scribe Usage by App</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  // Data already sorted by totalSessions DESC from backend
  const chartData = data.map(item => ({
    name: item.appName || 'Unknown',
    sessions: item.totalSessions || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Bells Virtual Scribe Usage by App</h3>
        <span className="chart-subtitle">Completed transcription sessions for selected tenant and date range</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} />
          <YAxis />
          <Tooltip
            cursor={false}
            contentStyle={{
              background: 'var(--color-bg-elevated, #fff)',
              border: '1px solid var(--color-border, #e2e8f0)',
              borderRadius: 'var(--radius-md, 8px)'
            }}
          />
          <Bar dataKey="sessions" fill={getChartColor(0)} name="Total Sessions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Delivery Schedules Chart
export function DeliveryFrequencyChart({ data }) {
  if (!data || data.length === 0) return null
  
  const freqCounts = data.reduce((acc, item) => {
    acc[item.frequency] = (acc[item.frequency] || 0) + 1
    return acc
  }, {})
  
  const chartData = Object.entries(freqCounts).map(([name, value]) => ({ name, value }))
  
  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Frequency Distribution</h3>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="name" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="value" fill={getChartColor(5)} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Practitioner Usage Chart
export function PractitionerUsageChart({ data }) {
  if (!data || data.length === 0) return null
  
  const chartData = data
    .filter(item => item.practitionerName && item.visits !== undefined)
    .map(item => ({
      name: truncateId(item.practitionerName),
      visits: item.visits || 0
    }))
  
  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Practitioner Visits Comparison</h3>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="name" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="visits" fill={getChartColor(0)} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Unsigned Notes Charts
const getUnsignedNotesAgingBuckets = (notes) => {
  const buckets = [
    { bucket: '0-1 days', count: 0 },
    { bucket: '2-3 days', count: 0 },
    { bucket: '4-7 days', count: 0 },
    { bucket: '8+ days', count: 0 }
  ]

  if (!Array.isArray(notes)) return buckets

  notes.forEach(item => {
    const rawDays = item?.daysPending
    if (rawDays === undefined || rawDays === null || rawDays === '') return
    const days = Number(rawDays)
    if (!Number.isFinite(days)) return

    if (days <= 1) buckets[0].count += 1
    else if (days <= 3) buckets[1].count += 1
    else if (days <= 7) buckets[2].count += 1
    else buckets[3].count += 1
  })

  return buckets
}

export function UnsignedNotesTrendChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Unsigned Notes Aging Distribution</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Unsigned Notes Aging Distribution</h3>
        <span className="chart-subtitle">{data.length} total unsigned notes</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={getUnsignedNotesAgingBuckets(data)}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="bucket" />
          <YAxis allowDecimals={false} />
          <Tooltip formatter={(value) => [value, 'Notes']} />
          <Bar dataKey="count" fill={getChartColor(3)} name="Unsigned Notes" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function UnsignedNotesByPractitionerChart({ data }) {
  if (!data || data.length === 0) return null

  const practitionerCounts = data.reduce((acc, item) => {
    if (!item.practitioner) return acc
    acc[item.practitioner] = (acc[item.practitioner] || 0) + 1
    return acc
  }, {})

  const chartData = Object.entries(practitionerCounts)
    .map(([name, value]) => ({
      name: truncateId(name),
      value
    }))
    .sort((a, b) => b.value - a.value)

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Unsigned Notes by Practitioner</h3>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="name" />
          <YAxis />
          <Tooltip />
          <Bar dataKey="value" fill={getChartColor(4)} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Adoption & Analytics Charts (NEW)
// ---------------------------------------------------------------------------

// User Cohorts - New users by month they joined
export function UserCohortsChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>User Cohorts</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    month: item.cohort_month || item.month,
    users: item.new_users || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>User Cohorts</h3>
        <span className="chart-subtitle">New users by month joined</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis />
          <Tooltip />
          <Bar dataKey="users" fill={getChartColor(1)} name="New Users" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Retention Trend - Weekly retention rate over time
export function RetentionTrendChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Retention Trend</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    week: item.week,
    rate: item.retention_rate || 0,
    activeUsers: item.active_users || 0,
    retainedUsers: item.retained_users || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Retention Trend</h3>
        <span className="chart-subtitle">Week-over-week retention rate</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="week" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} unit="%" />
          <Tooltip formatter={(value, name) => {
            if (name === 'rate') return [`${value}%`, 'Retention Rate']
            return [value, name]
          }} />
          <Legend />
          <Line type="monotone" dataKey="rate" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981' }} name="Retention Rate %" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// Daily Active Users - DAU trend over time
export function DailyActiveUsersChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Daily Active Users</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    date: item.activity_date ? item.activity_date.split('T')[0] : item.date,
    users: item.daily_active_users || item.users || 0,
    sessions: item.daily_sessions || item.sessions || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Daily Active Users</h3>
        <span className="chart-subtitle">DAU over the past 30 days</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line type="monotone" dataKey="users" stroke="#38bdf8" strokeWidth={2} dot={{ fill: '#38bdf8' }} name="Active Users" />
          <Line type="monotone" dataKey="sessions" stroke="#f59e0b" strokeWidth={2} dot={{ fill: '#f59e0b' }} name="Sessions" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// Cumulative Users - Total users over time
export function CumulativeUsersChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Cumulative User Growth</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    month: item.month,
    total: item.cumulative_users || 0,
    newUsers: item.new_users || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Cumulative User Growth</h3>
        <span className="chart-subtitle">Total users over time</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <AreaChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="month" tick={{ fontSize: 11 }} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Area type="monotone" dataKey="total" stroke="#06b6d4" fill="rgba(6, 182, 212, 0.3)" name="Total Users" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

// Weekly User Trends - Week-over-week usage
export function WeeklyUserTrendsChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Weekly User Trends</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const metricOptions = [
    {
      key: 'users',
      label: 'Weekly Active Users',
      color: '#38bdf8',
      tooltipLabel: 'Weekly Active Users',
      unit: ''
    },
    {
      key: 'totalSessions',
      label: 'Total Sessions',
      color: getChartColor(2),
      tooltipLabel: 'Total Sessions',
      unit: ''
    },
    {
      key: 'totalDurationInMinutes',
      label: 'Total Audio Minutes',
      color: '#f59e0b',
      tooltipLabel: 'Total Audio Minutes',
      unit: ' min'
    }
  ]

  const [activeMetric, setActiveMetric] = useState(metricOptions[0].key)
  const activeConfig = metricOptions.find(option => option.key === activeMetric) || metricOptions[0]

  const toNumber = (value) => {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }

  const formatWeekLabel = (value) => {
    if (!value) return 'Unknown'
    const text = String(value)
    if (text.includes('T')) return text.split('T')[0]
    if (text.includes(' ')) return text.split(' ')[0]
    return text
  }

  const chartData = data.map(item => ({
    week: formatWeekLabel(
      item.week_start ||
      item.weekStart ||
      item.week ||
      item.activity_date ||
      item.date
    ),
    users: toNumber(item.users),
    totalSessions: toNumber(item.total_sessions ?? item.totalSessions),
    totalDurationInMinutes: toNumber(item.total_duration_minutes ?? item.totalDurationInMinutes)
  }))

  const handleExport = () => {
    const headers = ['Week', 'Users', 'Total Sessions', 'Total Duration (min)']
    const rows = chartData.map(row => ({
      'Week': row.week,
      'Users': row.users,
      'Total Sessions': row.totalSessions,
      'Total Duration (min)': row.totalDurationInMinutes
    }))
    const today = new Date().toISOString().split('T')[0]
    downloadCsv(`weekly_user_trends_${today}.csv`, headers, rows)
  }

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3>Weekly User Trends</h3>
        </div>
        <div className="chart-header-actions">
          <div className="chart-toggle-group">
            {metricOptions.map(option => (
              <button
                key={option.key}
                type="button"
                className={`chart-export-btn ${activeMetric === option.key ? 'active' : ''}`}
                onClick={() => setActiveMetric(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <button className="chart-export-btn" onClick={handleExport} title="Export CSV">
            Export CSV
          </button>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="week" tick={{ fontSize: 10 }} />
          <YAxis />
          <Tooltip formatter={(value) => [
            `${value}${activeConfig.unit}`,
            activeConfig.tooltipLabel
          ]} />
          <Line
            type="monotone"
            dataKey={activeConfig.key}
            stroke={activeConfig.color}
            strokeWidth={2}
            dot={{ fill: activeConfig.color }}
            name={activeConfig.tooltipLabel}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// Peak Hours - Busiest hours of the day
export function PeakHoursChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Peak Usage Hours</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    hour: item.label || `${item.hour}:00`,
    events: item.events || 0,
    users: item.users || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Peak Usage Hours</h3>
        <span className="chart-subtitle">Activity by hour of day</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey="events" fill="#38bdf8" name="Events" />
          <Bar dataKey="users" fill="#10b981" name="Users" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Peak Days - Busiest days of the week
export function PeakDaysChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Peak Usage Days</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    day: item.dayName || item.day,
    events: item.events || 0,
    users: item.users || 0,
    sessions: item.sessions || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Peak Usage Days</h3>
        <span className="chart-subtitle">Activity by day of week</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="day" tick={{ fontSize: 11 }} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Bar dataKey="events" fill="#38bdf8" name="Events" />
          <Bar dataKey="users" fill="#10b981" name="Users" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Activation Trend - Weekly activation rate over time
export function ActivationTrendChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Activation Rate Trend</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    week: item.week,
    rate: item.activation_rate || 0,
    started: item.users_started || 0,
    finalized: item.users_finalized || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Activation Rate Trend</h3>
        <span className="chart-subtitle">% of users who completed a session each week</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="week" tick={{ fontSize: 10 }} />
          <YAxis domain={[0, 100]} unit="%" />
          <Tooltip formatter={(value, name) => {
            if (name === 'rate') return [`${value}%`, 'Activation Rate']
            return [value, name]
          }} />
          <Legend />
          <Line type="monotone" dataKey="rate" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981' }} name="Activation Rate %" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

// Session Funnel - Session lifecycle progression
export function SessionFunnelChart({ data }) {
  if (!data) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Session Funnel</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = [
    { stage: 'Created', count: data.sessions_created || 0 },
    { stage: 'Transcribed', count: data.sessions_transcribed || 0 },
    { stage: 'Updated', count: data.sessions_updated || 0 },
    { stage: 'Finalized', count: data.sessions_finalized || 0 }
  ]

  const completionRate = data.completion_rate || 0
  const transcriptionRate = data.transcription_rate || 0

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Session Funnel</h3>
        <span className="chart-subtitle">
          Completion: {completionRate}% | Transcription: {transcriptionRate}%
        </span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData} layout="vertical">
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis type="number" />
          <YAxis type="category" dataKey="stage" width={80} />
          <Tooltip />
          <Bar dataKey="count" fill="#38bdf8" name="Sessions">
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getChartColor(index)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

// Audio Distribution - Session length patterns
export function AudioDistributionChart({ data }) {
  if (!data || data.length === 0) {
    return (
      <div className="chart-card">
        <div className="chart-header">
          <h3>Audio Duration Distribution</h3>
          <span className="chart-no-data">No data available</span>
        </div>
      </div>
    )
  }

  const chartData = data.map(item => ({
    bucket: item.bucket || item.duration_bucket,
    count: item.count || item.session_count || 0,
    avgMinutes: item.avgMinutes || item.avg_minutes || 0
  }))

  return (
    <div className="chart-card">
      <div className="chart-header">
        <h3>Audio Duration Distribution</h3>
        <span className="chart-subtitle">Session length patterns</span>
      </div>
      <ResponsiveContainer width="100%" height={300}>
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
          <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
          <YAxis />
          <Tooltip formatter={(value, name) => {
            if (name === 'avgMinutes') return [`${value} min`, 'Avg Duration']
            return [value, 'Sessions']
          }} />
          <Legend />
          <Bar dataKey="count" fill={getChartColor(1)} name="Sessions" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

