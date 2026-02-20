import React from 'react'
import LoadingSpinner from './LoadingSpinner'
import ProgressBar from './ProgressBar'
import SkeletonLoader from './SkeletonLoader'
import './LoadingState.css'

function LoadingState({
  type = 'spinner', // 'spinner', 'skeleton', 'progress'
  variant = 'primary',
  size = 'md',
  message = null,
  progress = null, // For progress bar type
  skeletonType = 'card', // For skeleton type
  skeletonCount = 1,
  error = null,
  onRetry = null,
  fullScreen = false,
  className = ''
}) {
  // Error state with retry option
  if (error) {
    return (
      <div className={`loading-state-error ${className}`}>
        <div className="error-icon">⚠️</div>
        <div className="error-message">
          {error.message || 'An error occurred while loading data'}
        </div>
        {onRetry && (
          <button 
            className="btn btn-primary btn-sm error-retry-btn"
            onClick={onRetry}
          >
            <span>Retry</span>
          </button>
        )}
      </div>
    )
  }

  // Loading states
  switch (type) {
    case 'skeleton':
      return (
        <SkeletonLoader 
          type={skeletonType}
          count={skeletonCount}
          message={message}
          className={className}
        />
      )
    
    case 'progress':
      return (
        <div className={`loading-state-progress ${className}`}>
          <ProgressBar 
            progress={progress || 0}
            variant={variant}
            size={size}
            showLabel={!!message}
            label={message}
            animated={true}
          />
        </div>
      )
    
    case 'spinner':
    default:
      return (
        <LoadingSpinner
          size={size}
          variant={variant}
          message={message}
          fullScreen={fullScreen}
          className={className}
        />
      )
  }
}

export default LoadingState
