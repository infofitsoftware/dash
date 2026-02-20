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

function getRelativeTime(dateStr) {
  if (!dateStr) return ''
  try {
    const date = new Date(dateStr)
    if (isNaN(date.getTime())) return ''
    const now = new Date()
    const diffMs = now - date
    const diffSec = Math.floor(diffMs / 1000)
    const diffMin = Math.floor(diffSec / 60)
    const diffHour = Math.floor(diffMin / 60)
    const diffDay = Math.floor(diffHour / 24)

    if (diffSec < 60) return 'just now'
    if (diffMin < 60) return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`
    if (diffHour < 24) return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`
    if (diffDay < 30) return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`
    return `${Math.floor(diffDay / 30)} month${Math.floor(diffDay / 30) > 1 ? 's' : ''} ago`
  } catch {
    return ''
  }
}

function UserStatusSummaryTable({
  data,
  loading,
  onUserClick,
  selectedUser,
  onClearFilter
}) {
  const columns = [
    { key: 'user_id', header: 'User ID' },
    { key: 'queued_count', header: 'Queued' },
    { key: 'in_progress_count', header: 'In Progress' },
    { key: 'finalized_count', header: 'Finalized' },
    { key: 'total_actions', header: 'Total Audit Actions' },
    { key: 'last_activity_time', header: 'Last Activity (UTC)' }
  ]

  const exportToCSV = () => {
    if (!data || data.length === 0) return

    const headers = columns.map(col => `"${col.header}"`).join(',')
    const rows = data.map(row =>
      columns.map(col => {
        let value = row[col.key] ?? ''
        if (col.key === 'last_activity_time') {
          value = formatUTC(value)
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
    link.download = `user_status_summary_${today}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>User Status Summary</h2>
        </div>
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <span>Loading user summary...</span>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>User Status Summary</h2>
        </div>
        <div className="no-data">
          <div className="no-data-message">No user activity data available</div>
        </div>
      </div>
    )
  }

  return (
    <div className="data-table-card">
      <div className="data-table-header">
        <h2>User Status Summary</h2>
        <div className="data-table-actions">
          {selectedUser && (
            <button className="clear-filter-btn" onClick={onClearFilter}>
              Clear Filter: {selectedUser.length > 12 ? selectedUser.slice(0, 12) + '...' : selectedUser}
            </button>
          )}
          <span className="record-count-badge">{data.length} users</span>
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
            {data.map((row, rowIdx) => {
              const inProgressCount = row.in_progress_count || 0
              return (
                <tr
                  key={rowIdx}
                  className={selectedUser === row.user_id ? 'selected-row' : ''}
                >
                  <td>
                    <button
                      className="user-link-btn"
                      onClick={() => onUserClick && onUserClick(row.user_id)}
                      title={`Filter by ${row.user_id}`}
                    >
                      {row.user_id && row.user_id.length > 20
                        ? row.user_id.slice(0, 20) + '...'
                        : row.user_id}
                    </button>
                  </td>
                  <td className="status-queued-cell">{row.queued_count || 0}</td>
                  <td className={inProgressCount > 3 ? 'status-in-progress-highlight' : 'status-in-progress-cell'}>
                    {inProgressCount}
                  </td>
                  <td className="status-finalized-cell">{row.finalized_count || 0}</td>
                  <td>{row.total_actions || 0}</td>
                  <td title={getRelativeTime(row.last_activity_time)}>
                    {formatUTC(row.last_activity_time)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default UserStatusSummaryTable
