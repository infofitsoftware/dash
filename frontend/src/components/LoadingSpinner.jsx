import React from 'react'
import './LoadingSpinner.css'

function LoadingSpinner({ 
  size = 'md', // 'sm', 'md', 'lg'
  variant = 'primary', // 'primary', 'secondary', 'success', 'warning', 'danger'
  message = null,
  fullScreen = false,
  className = ''
}) {
  const spinnerClasses = [
    'loading-spinner',
    `loading-spinner-${size}`,
    `loading-spinner-${variant}`,
    className
  ].filter(Boolean).join(' ')

  const content = (
    <div className={fullScreen ? 'loading-spinner-fullscreen' : 'loading-spinner-container'}>
      <div className={spinnerClasses}>
        <div className="spinner-ring"></div>
        <div className="spinner-ring"></div>
        <div className="spinner-ring"></div>
      </div>
      {message && (
        <div className="loading-spinner-message">{message}</div>
      )}
    </div>
  )

  return content
}

export default LoadingSpinner
