import React, { useState } from 'react'
import './MetricCard.css'

function MetricCard({ metric }) {
  const [showTooltip, setShowTooltip] = useState(false)

  // Safety check for undefined metric
  if (!metric) {
    return null
  }

  // Only show change indicator if we have real comparison data (non-zero change or explicit up/down trend)
  const hasRealChange = metric.change !== 0 && metric.trend !== 'neutral'
  const isPositive = metric.change > 0
  const trendIcon = metric.trend === 'up' ? '↑' : metric.trend === 'down' ? '↓' : ''
  const changeColor = isPositive ? '#10b981' : '#ef4444'

  const formatValue = (value, unit) => {
    if (typeof value === 'string') return value
    if (value === null || value === undefined) return '0'

    let formatted
    if (Number.isInteger(value)) {
      formatted = value.toLocaleString()
    } else {
      // Use metric-specific precision if provided
      const decimals = metric.precision ?? 1
      formatted = value.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
      })
    }

    // Add unit suffix if provided
    if (unit) {
      return `${formatted} ${unit}`
    }
    return formatted
  }

  // Generate safe ID for ARIA
  const labelId = metric.label ? `metric-label-${metric.label.replace(/\s+/g, '-').toLowerCase()}` : `metric-label-${Math.random().toString(36).substr(2, 9)}`

  return (
    <div
      className="metric-card"
      role="article"
      aria-labelledby={labelId}
      onMouseEnter={() => metric.helper && setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className="metric-label" id={labelId}>
        {metric.label || 'Metric'}
        {metric.helper && (
          <span 
            className="metric-info-icon" 
            aria-label={`Information about ${metric.label}`}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setShowTooltip(!showTooltip)
              }
            }}
          >
            ⓘ
          </span>
        )}
      </div>
      <div className="metric-value" aria-live="polite" aria-atomic="true">
        {formatValue(metric.value, metric.unit)}
      </div>
      {metric.subtext ? (
        <div className="metric-subtext">{metric.subtext}</div>
      ) : hasRealChange ? (
        <div className="metric-change" style={{ color: changeColor }}>
          <span className="change-percent">
            {isPositive ? '+' : ''}{metric.change.toFixed(1)}% {trendIcon}
          </span>
        </div>
      ) : (
        <div className="metric-change metric-change-neutral">
          <span className="change-percent-neutral">Current period</span>
        </div>
      )}
      {showTooltip && metric.helper && (
        <div className="metric-tooltip">{metric.helper}</div>
      )}
    </div>
  )
}

export default MetricCard
