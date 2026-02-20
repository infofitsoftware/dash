import React from 'react'
import './ErrorState.css'

function ErrorState({
  error = null,
  title = 'Something went wrong',
  message = null,
  variant = 'error', // 'error' | 'warning' | 'critical'
  onRetry = null,
  onGoBack = null,
  onContactSupport = null,
  showDetails = false,
  className = '',
  size = 'md' // 'sm' | 'md' | 'lg'
}) {
  const errorMessage = error?.message || message || 'An unexpected error occurred. Please try again.'
  const errorDetails = error?.details || error?.stack || null

  const getErrorIcon = () => {
    switch (variant) {
      case 'critical':
        return '💥'
      case 'warning':
        return '⚠️'
      case 'error':
      default:
        return '❌'
    }
  }

  const getErrorColor = () => {
    switch (variant) {
      case 'critical':
        return 'danger'
      case 'warning':
        return 'warning'
      case 'error':
      default:
        return 'danger'
    }
  }

  return (
    <div className={`error-state error-state-${variant} error-state-${size} ${className}`}>
      <div className={`error-state-icon error-state-icon-${getErrorColor()}`}>
        {getErrorIcon()}
      </div>
      <h3 className={`error-state-title error-state-title-${getErrorColor()}`}>{title}</h3>
      <p className="error-state-message">{errorMessage}</p>
      
      {showDetails && errorDetails && (
        <details className="error-state-details">
          <summary className="error-state-details-summary">Technical Details</summary>
          <pre className="error-state-details-content">{errorDetails}</pre>
        </details>
      )}

      {(onRetry || onGoBack || onContactSupport) && (
        <div className="error-state-actions">
          {onRetry && (
            <button
              className="error-state-action error-state-action-primary"
              onClick={onRetry}
            >
              <span>🔄</span>
              Retry
            </button>
          )}
          {onGoBack && (
            <button
              className="error-state-action error-state-action-secondary"
              onClick={onGoBack}
            >
              <span>←</span>
              Go Back
            </button>
          )}
          {onContactSupport && (
            <button
              className="error-state-action error-state-action-secondary"
              onClick={onContactSupport}
            >
              <span>💬</span>
              Contact Support
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default ErrorState
