import React from 'react'
import './DataTable.css'

function DataTable({ title, subtitle, columns, data, loading }) {
  const exportToCSV = () => {
    if (!data || data.length === 0) return

    // Create CSV header
    const headers = columns.map(col => `"${col.header}"`).join(',')

    // Create CSV rows
    const rows = data.map(row =>
      columns.map(col => {
        const value = row[col.key] ?? ''
        // Escape quotes and wrap in quotes
        const escaped = String(value).replace(/"/g, '""')
        return `"${escaped}"`
      }).join(',')
    )

    // Combine header and rows
    const csv = [headers, ...rows].join('\n')

    // Create and trigger download
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${title.replace(/\s+/g, '_').toLowerCase()}_export.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }
  if (loading) {
    return (
      <div className="data-table-card">
        <div className="data-table-title">
          <h2>{title}</h2>
          {subtitle && <span className="card-subtitle">{subtitle}</span>}
        </div>
        <div className="loading-state">Loading...</div>
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div className="data-table-card">
        <div className="data-table-header">
          <div className="data-table-title">
            <h2>{title}</h2>
            {subtitle && <span className="card-subtitle">{subtitle}</span>}
          </div>
          <span className="record-count-badge" style={{background: '#95a5a6'}}>0 records</span>
        </div>
        <div className="no-data">
          <div className="no-data-icon"></div>
          <div className="no-data-message">No data available</div>
          <div className="no-data-hint">Try adjusting your filters to see more results</div>
        </div>
      </div>
    )
  }

  return (
    <div className="data-table-card" role="region" aria-labelledby={`table-title-${title.replace(/\s+/g, '-').toLowerCase()}`}>
      <div className="data-table-header">
        <div className="data-table-title">
          <h2 id={`table-title-${title.replace(/\s+/g, '-').toLowerCase()}`}>{title}</h2>
          {subtitle && <span className="card-subtitle">{subtitle}</span>}
        </div>
        <div className="data-table-actions">
          <span className="record-count-badge" aria-live="polite" aria-atomic="true">
            {data.length} {data.length === 1 ? 'record' : 'records'}
          </span>
          <button 
            className="export-csv-btn" 
            onClick={exportToCSV}
            aria-label={`Export ${title} data to CSV`}
            type="button"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            Export CSV
          </button>
        </div>
      </div>
      <div className="table-wrapper">
        <table className="data-table" role="table" aria-label={title}>
          <thead>
            <tr>
              {columns.map((col, index) => (
                <th key={index} scope="col">{col.header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {columns.map((col, colIndex) => {
                  try {
                    const cellValue = col.render 
                      ? col.render(row[col.key], row) 
                      : (row[col.key] ?? 'N/A')
                    return (
                      <td 
                        key={colIndex}
                        data-label={columns[colIndex].header}
                      >
                        {cellValue}
                      </td>
                    )
                  } catch (error) {
                    console.error(`Error rendering cell [${rowIndex}, ${colIndex}]:`, error)
                    return <td key={colIndex} aria-label="Error loading cell">Error</td>
                  }
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export default DataTable

