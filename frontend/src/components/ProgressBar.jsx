import React from 'react'
import './ProgressBar.css'

function ProgressBar({ 
  progress = 0, // 0-100
  variant = 'primary', // 'primary', 'success', 'warning', 'danger'
  size = 'md', // 'sm', 'md', 'lg'
  showLabel = false,
  label = null,
  animated = true,
  className = ''
}) {
  const clampedProgress = Math.min(100, Math.max(0, progress))
  const displayLabel = label || (showLabel ? `${Math.round(clampedProgress)}%` : null)

  const progressBarClasses = [
    'progress-bar',
    `progress-bar-${size}`,
    `progress-bar-${variant}`,
    animated ? 'progress-bar-animated' : '',
    className
  ].filter(Boolean).join(' ')

  return (
    <div className={progressBarClasses}>
      <div className="progress-bar-track">
        <div 
          className="progress-bar-fill"
          style={{ width: `${clampedProgress}%` }}
          role="progressbar"
          aria-valuenow={clampedProgress}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {animated && <div className="progress-bar-shine"></div>}
        </div>
      </div>
      {displayLabel && (
        <div className="progress-bar-label">{displayLabel}</div>
      )}
    </div>
  )
}

export default ProgressBar
