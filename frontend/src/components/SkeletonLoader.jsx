import React from 'react'
import './SkeletonLoader.css'

function SkeletonLoader({ 
  type = 'card', 
  count = 1, 
  message = null,
  className = '',
  variant = 'default' // 'default', 'pulse', 'wave', 'shimmer'
}) {
  const renderSkeleton = () => {
    switch (type) {
      case 'card':
        return (
          <div className={`skeleton-card skeleton-${variant} ${className}`}>
            <div className="skeleton-line skeleton-title"></div>
            <div className="skeleton-line skeleton-value"></div>
            <div className="skeleton-line skeleton-subtitle"></div>
          </div>
        )
      case 'metric-card':
        return (
          <div className={`skeleton-card skeleton-metric-card skeleton-${variant} ${className}`}>
            <div className="skeleton-line skeleton-label"></div>
            <div className="skeleton-line skeleton-metric-value"></div>
            <div className="skeleton-line skeleton-change"></div>
          </div>
        )
      case 'table':
        return (
          <div className={`skeleton-table skeleton-${variant} ${className}`}>
            <div className="skeleton-table-header">
              <div className="skeleton-line skeleton-header"></div>
              <div className="skeleton-line skeleton-header"></div>
              <div className="skeleton-line skeleton-header"></div>
            </div>
            {[...Array(5)].map((_, i) => (
              <div key={i} className="skeleton-row">
                <div className="skeleton-line skeleton-cell"></div>
                <div className="skeleton-line skeleton-cell"></div>
                <div className="skeleton-line skeleton-cell"></div>
              </div>
            ))}
          </div>
        )
      case 'chart':
        return (
          <div className={`skeleton-chart skeleton-${variant} ${className}`}>
            <div className="skeleton-chart-header">
              <div className="skeleton-line skeleton-chart-title"></div>
              <div className="skeleton-line skeleton-chart-subtitle"></div>
            </div>
            <div className="skeleton-chart-content"></div>
          </div>
        )
      case 'list':
        return (
          <div className={`skeleton-list skeleton-${variant} ${className}`}>
            {[...Array(3)].map((_, i) => (
              <div key={i} className="skeleton-list-item">
                <div className="skeleton-line skeleton-avatar"></div>
                <div className="skeleton-list-content">
                  <div className="skeleton-line skeleton-list-title"></div>
                  <div className="skeleton-line skeleton-list-subtitle"></div>
                </div>
              </div>
            ))}
          </div>
        )
      case 'text':
        return (
          <div className={`skeleton-text skeleton-${variant} ${className}`}>
            <div className="skeleton-line skeleton-text-line"></div>
            <div className="skeleton-line skeleton-text-line"></div>
            <div className="skeleton-line skeleton-text-line skeleton-text-line-short"></div>
          </div>
        )
      case 'button':
        return (
          <div className={`skeleton-button skeleton-${variant} ${className}`}>
            <div className="skeleton-line skeleton-button-content"></div>
          </div>
        )
      default:
        return <div className={`skeleton-line skeleton-${variant} ${className}`}></div>
    }
  }

  const renderWithMessage = (skeleton) => {
    if (!message) return skeleton
    return (
      <div className="skeleton-with-message">
        {skeleton}
        <div className="skeleton-message">{message}</div>
      </div>
    )
  }

  if (count > 1) {
    return (
      <div className="skeleton-container">
        {[...Array(count)].map((_, i) => (
          <React.Fragment key={i}>
            {renderWithMessage(renderSkeleton())}
          </React.Fragment>
        ))}
      </div>
    )
  }

  return renderWithMessage(renderSkeleton())
}

export default SkeletonLoader

