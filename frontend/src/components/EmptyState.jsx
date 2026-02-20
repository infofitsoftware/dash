import React from 'react'
import './EmptyState.css'

// Default icons for different scenarios
const defaultIcons = {
  default: '📭',
  noData: '📊',
  noResults: '🔍',
  noAccess: '🔒',
  noConnection: '📡',
  empty: '📋',
  search: '🔎',
  filter: '🎯'
}

function EmptyState({
  icon = null,
  title = 'No Data Available',
  message = 'There is no data to display at this time.',
  variant = 'default',  // 'default' | 'noData' | 'noResults' | 'noAccess' | 'noConnection' | 'empty' | 'search' | 'filter'
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  illustration = null, // Custom illustration component
  className = '',
  size = 'md' // 'sm' | 'md' | 'lg'
}) {
  const displayIcon = icon !== null ? icon : (defaultIcons[variant] || defaultIcons.default)
  const hasActions = (actionLabel && onAction) || (secondaryActionLabel && onSecondaryAction)

  return (
    <div 
      className={`empty-state empty-state-${variant} empty-state-${size} ${className}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {illustration ? (
        <div className="empty-state-illustration" aria-hidden="true">{illustration}</div>
      ) : (
        <div className={`empty-state-icon empty-state-icon-${variant}`} aria-hidden="true">
          {displayIcon}
        </div>
      )}
      <h3 className={`empty-state-title empty-state-title-${variant}`}>{title}</h3>
      <p className="empty-state-message">{message}</p>
      {hasActions && (
        <div className="empty-state-actions" role="group" aria-label="Empty state actions">
          {actionLabel && onAction && (
            <button
              className={`empty-state-action empty-state-action-primary`}
              onClick={onAction}
              type="button"
            >
              {actionLabel}
            </button>
          )}
          {secondaryActionLabel && onSecondaryAction && (
            <button
              className={`empty-state-action empty-state-action-secondary`}
              onClick={onSecondaryAction}
              type="button"
            >
              {secondaryActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default EmptyState

