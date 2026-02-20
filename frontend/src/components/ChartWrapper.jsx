import React, { useRef, useState } from 'react'
import Card from './Card'
import SkeletonLoader from './SkeletonLoader'
import EmptyState from './EmptyState'
import { exportChartAsPNG, exportChartAsSVG, exportChartAsPDF, createChartDescription, generateChartAriaLabel } from '../utils/chartUtils'
import './ChartWrapper.css'

function ChartWrapper({ 
  title, 
  children, 
  loading = false, 
  empty = false,
  emptyMessage = 'No data available for this chart.',
  tooltip,
  className = '',
  headerAction,
  chartType = 'bar',
  dataPoints = 0,
  dataSummary = {},
  showExport = true,
  ariaLabel,
  ariaDescription
}) {
  const chartRef = useRef(null)
  const [exportMenuOpen, setExportMenuOpen] = useState(false)

  const handleExport = async (format) => {
    if (!chartRef.current) return
    
    const chartElement = chartRef.current.querySelector('.chart-container') || chartRef.current
    const filename = `${title.replace(/\s+/g, '-').toLowerCase()}-${new Date().toISOString().split('T')[0]}`

    switch (format) {
      case 'png':
        await exportChartAsPNG(chartElement, `${filename}.png`)
        break
      case 'svg':
        exportChartAsSVG(chartElement, `${filename}.svg`)
        break
      case 'pdf':
        await exportChartAsPDF(chartElement, `${filename}.pdf`, title)
        break
      default:
        break
    }
    
    setExportMenuOpen(false)
  }

  const chartDescription = createChartDescription(title, tooltip || '', dataSummary)
  const chartAriaLabel = ariaLabel || generateChartAriaLabel(title, chartType, dataPoints)

  if (loading) {
    return (
      <Card title={title} className={`chart-wrapper ${className}`}>
        <div className="chart-skeleton" aria-label={`Loading ${title} chart`} />
      </Card>
    )
  }

  if (empty) {
    return (
      <Card 
        title={title} 
        className={`chart-wrapper ${className}`}
        empty={true}
        emptyState={<EmptyState icon="" message={emptyMessage} />}
      />
    )
  }

  return (
    <Card 
      title={title} 
      className={`chart-wrapper ${className}`}
      headerAction={
        <>
          {showExport && (
            <div className="chart-export-menu">
              <button
                className="chart-export-btn"
                onClick={() => handleExport('png')}
                aria-label={`Export ${title} as PNG`}
                title="Export as PNG"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <path d="M9 9h6v6H9z" />
                </svg>
                PNG
              </button>
              <button
                className="chart-export-btn"
                onClick={() => handleExport('svg')}
                aria-label={`Export ${title} as SVG`}
                title="Export as SVG"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
                SVG
              </button>
              <button
                className="chart-export-btn"
                onClick={() => handleExport('pdf')}
                aria-label={`Export ${title} as PDF`}
                title="Export as PDF"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
                PDF
              </button>
            </div>
          )}
          {headerAction}
        </>
      }
    >
      <div 
        ref={chartRef}
        className="chart-content"
        role="img"
        aria-label={chartAriaLabel}
        aria-describedby={tooltip ? `chart-desc-${title.replace(/\s+/g, '-')}` : undefined}
        tabIndex={0}
      >
        {tooltip && (
          <div 
            className="chart-description" 
            id={`chart-desc-${title.replace(/\s+/g, '-')}`}
            aria-hidden="true"
          >
            {chartDescription}
          </div>
        )}
        <div className="chart-container">
          {children}
        </div>
      </div>
    </Card>
  )
}

export default ChartWrapper

