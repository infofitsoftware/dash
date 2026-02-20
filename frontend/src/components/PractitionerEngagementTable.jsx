import React from 'react'
import './DataTable.css'

function formatUTC(dateStr) {
  if (!dateStr) return 'N/A'
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return 'N/A'
    return date.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
  } catch {
    return 'N/A'
  }
}

// Completion ratio badge - Green >=85%, Yellow 60-84%, Red <60%
function getCompletionBadge(ratio) {
  if (ratio === null || ratio === undefined) {
    return <span className="status-badge">N/A</span>
  }

  const value = parseFloat(ratio)
  let badgeClass = 'status-failed' // Red <60%
  if (value >= 85) {
    badgeClass = 'status-success' // Green >=85%
  } else if (value >= 60) {
    badgeClass = 'status-warning' // Yellow 60-84%
  }

  return <span className={`status-badge ${badgeClass}`}>{value.toFixed(1)}%</span>
}

// Recency badge
function getRecencyBadge(badge) {
  if (!badge) return null

  let badgeClass = 'status-info'
  if (badge === 'Today') {
    badgeClass = 'status-success'
  } else if (badge === 'This Week') {
    badgeClass = 'status-info'
  } else if (badge === 'Inactive') {
    badgeClass = 'status-archived'
  }

  return <span className={`status-badge ${badgeClass}`} style={{ marginLeft: '8px' }}>{badge}</span>
}

function PractitionerEngagementTable({
  data,
  loading,
  onRowClick,
  selectedPractitioner,
  onClearFilter
}) {
  const columns = [
    { key: 'practitionerId', header: 'Practitioner ID' },
    { key: 'completedSessions', header: 'Sessions' },
    { key: 'activeDays30d', header: 'Active Days (Last 30 Days)' },
    { key: 'sessionsPerActiveDay', header: 'Sessions per Active Day' },
    { key: 'completionRatio', header: 'Completion Ratio' },
    { key: 'lastActiveUtc', header: 'Last Active (UTC)' }
  ]

  const exportToCSV = () => {
    if (!data || data.length === 0) return

    const headers = columns.map(col => `"${col.header}"`).join(',')
    const rows = data.map(row =>
      columns.map(col => {
        let value = row[col.key] ?? ''
        if (col.key === 'lastActiveUtc') {
          value = formatUTC(value)
        } else if (col.key === 'completionRatio') {
          value = `${value}%`
        } else if (col.key === 'sessionsPerActiveDay') {
          value = parseFloat(value).toFixed(1)
        }
        const escaped = String(value).replace(/"/g, '""')
        return `"${escaped}"`
      }).join(',')
    )
    const csv = [headers, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const today = new Date().toISOString().split('T')[0]
    link.download = `practitioner_engagement_${today}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>Practitioner Engagement Summary</h2>
        </div>
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <span>Loading practitioner data...</span>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>Practitioner Engagement Summary</h2>
        </div>
        <div className="no-data">
          <div className="no-data-icon">&#128100;</div>
          <div className="no-data-message">No practitioner activity data available</div>
          <div className="no-data-hint">Try adjusting your filters or select a different tenant</div>
        </div>
      </div>
    )
  }

  return (
    <div className="data-table-card">
      <div className="data-table-header">
        <h2>Practitioner Engagement Summary</h2>
        <div className="data-table-actions">
          {selectedPractitioner && (
            <button className="clear-filter-btn" onClick={onClearFilter}>
              Clear: {selectedPractitioner.length > 12 ? selectedPractitioner.slice(0, 12) + '...' : selectedPractitioner}
            </button>
          )}
          <span className="record-count-badge">{data.length} practitioners</span>
          <button className="export-csv-btn" onClick={exportToCSV}>
            Export CSV
          </button>
        </div>
      </div>
      <div className="table-wrapper">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col, idx) => (
                <th key={idx}>{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIdx) => (
              <tr
                key={rowIdx}
                className={`${selectedPractitioner === row.practitionerId ? 'selected-row' : ''} ${onRowClick ? 'clickable-row' : ''}`}
                onClick={() => onRowClick && onRowClick(row.practitionerId)}
                style={{ cursor: onRowClick ? 'pointer' : 'default' }}
              >
                <td>
                  <button
                    className="user-link-btn"
                    onClick={(e) => {
                      e.stopPropagation()
                      onRowClick && onRowClick(row.practitionerId)
                    }}
                    title={`View ${row.practitionerId} in Audit Trail`}
                  >
                    {row.practitionerId && row.practitionerId.length > 20
                      ? row.practitionerId.slice(0, 20) + '...'
                      : row.practitionerId}
                  </button>
                </td>
                <td>{row.completedSessions || 0}</td>
                <td>{row.activeDays30d || 0}</td>
                <td>{(row.sessionsPerActiveDay || 0).toFixed(1)}</td>
                <td>{getCompletionBadge(row.completionRatio)}</td>
                <td>
                  {formatUTC(row.lastActiveUtc)}
                  {row.recencyBadge && getRecencyBadge(row.recencyBadge)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default PractitionerEngagementTable
