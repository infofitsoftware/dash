import React from 'react'
import './DataTable.css'

function getReadinessBadge(readiness) {
  if (!readiness) return <span className="status-badge">N/A</span>

  const badgeMap = {
    'Adopted': 'status-success',
    'Ramping': 'status-warning',
    'At Risk': 'status-failed',
    'New': 'status-info',
  }
  const badgeClass = badgeMap[readiness] || 'status-info'
  return <span className={`status-badge ${badgeClass}`}>{readiness}</span>
}

function getActivationBadge(rate) {
  if (rate === null || rate === undefined) {
    return <span className="status-badge">N/A</span>
  }
  const value = parseFloat(rate)
  let badgeClass = 'status-failed'
  if (value >= 75) {
    badgeClass = 'status-success'
  } else if (value >= 50) {
    badgeClass = 'status-warning'
  }
  return <span className={`status-badge ${badgeClass}`}>{value.toFixed(1)}%</span>
}

function TenantAdoptionTable({ data, loading }) {
  const columns = [
    { key: 'tenantId', header: 'Tenant ID' },
    { key: 'activeUsersThisWeek', header: 'Active Users (This Week)' },
    { key: 'finalized14d', header: 'Finalized (14d)' },
    { key: 'activationRate', header: 'Activation Rate' },
    { key: 'readiness', header: 'Readiness' },
  ]

  const exportToCSV = () => {
    if (!data || data.length === 0) return

    const headers = columns.map(col => `"${col.header}"`).join(',')
    const rows = data.map(row =>
      columns.map(col => {
        let value = row[col.key] ?? ''
        if (col.key === 'activationRate') {
          value = `${value}%`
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
    link.download = `tenant_adoption_readiness_${today}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>Tenant Adoption Readiness</h2>
        </div>
        <div className="loading-state">
          <div className="loading-spinner"></div>
          <span>Loading tenant readiness data...</span>
        </div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <h2>Tenant Adoption Readiness</h2>
        </div>
        <div className="no-data">
          <div className="no-data-icon">&#127970;</div>
          <div className="no-data-message">No tenant readiness data available</div>
          <div className="no-data-hint">Readiness data requires at least one tenant with activity</div>
        </div>
      </div>
    )
  }

  return (
    <div className="data-table-card">
      <div className="data-table-header">
        <h2>Tenant Adoption Readiness</h2>
        <div className="data-table-actions">
          <span className="record-count-badge">{data.length} tenants</span>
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
              <tr key={rowIdx}>
                <td>
                  {row.tenantId && row.tenantId.length > 25
                    ? row.tenantId.slice(0, 25) + '...'
                    : row.tenantId}
                </td>
                <td>{row.activeUsersThisWeek || 0}</td>
                <td>{row.finalized14d || 0}</td>
                <td>{getActivationBadge(row.activationRate)}</td>
                <td>{getReadinessBadge(row.readiness)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default TenantAdoptionTable
