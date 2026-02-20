/**
 * Error Handling Utilities
 * Provides consistent error handling and formatting across the application
 */

/**
 * Formats an error object into a user-friendly message
 * @param {Error|Object|string} error - The error to format
 * @returns {string} Formatted error message
 */
export function formatErrorMessage(error) {
  if (!error) return 'An unknown error occurred'

  // If it's already a string, return it
  if (typeof error === 'string') return error

  // If it's an Error object, return the message
  if (error instanceof Error) return error.message

  // If it's an API error response
  if (error.response) {
    const data = error.response.data
    if (data?.detail) {
      if (typeof data.detail === 'string') return data.detail
      if (data.detail?.message) return data.detail.message
      if (Array.isArray(data.detail)) {
        return data.detail.map(d => d.msg || d).join(', ')
      }
    }
    if (data?.message) return data.message
    if (data?.error) return data.error
  }

  // If it's an object with a message property
  if (error.message) return error.message

  // Fallback
  return 'An unexpected error occurred'
}

/**
 * Gets error details for debugging
 * @param {Error|Object} error - The error to extract details from
 * @returns {Object} Error details object
 */
export function getErrorDetails(error) {
  if (!error) return null

  const details = {
    message: formatErrorMessage(error),
    timestamp: new Date().toISOString(),
    userAgent: navigator.userAgent,
    url: window.location.href
  }

  // Add stack trace if available
  if (error.stack) {
    details.stack = error.stack
  }

  // Add API response details if available
  if (error.response) {
    details.status = error.response.status
    details.statusText = error.response.statusText
    details.url = error.response.config?.url
    details.method = error.response.config?.method
  }

  // Add error code if available
  if (error.code) {
    details.code = error.code
  }

  return details
}

/**
 * Determines error severity level
 * @param {Error|Object} error - The error to analyze
 * @returns {string} Severity level: 'low' | 'medium' | 'high' | 'critical'
 */
export function getErrorSeverity(error) {
  if (!error) return 'medium'

  // Check HTTP status codes
  if (error.response) {
    const status = error.response.status
    if (status >= 500) return 'critical'
    if (status === 404 || status === 403) return 'low'
    if (status >= 400) return 'medium'
  }

  // Check error types
  if (error instanceof TypeError || error instanceof ReferenceError) {
    return 'high'
  }

  // Network errors
  if (error.message?.includes('Network') || error.message?.includes('timeout')) {
    return 'high'
  }

  return 'medium'
}

/**
 * Determines if error is retryable
 * @param {Error|Object} error - The error to check
 * @returns {boolean} Whether the error is retryable
 */
export function isRetryableError(error) {
  if (!error) return false

  // Network errors are usually retryable
  if (error.message?.includes('Network') || error.message?.includes('timeout')) {
    return true
  }

  // 5xx server errors are retryable
  if (error.response?.status >= 500) {
    return true
  }

  // 429 Too Many Requests is retryable
  if (error.response?.status === 429) {
    return true
  }

  // 4xx client errors are usually not retryable
  if (error.response?.status >= 400 && error.response?.status < 500) {
    return false
  }

  return true
}

/**
 * Creates a standardized error object
 * @param {Error|Object|string} error - The error to standardize
 * @param {Object} options - Additional options
 * @returns {Object} Standardized error object
 */
export function createErrorObject(error, options = {}) {
  const {
    context = null,
    action = null,
    metadata = {}
  } = options

  return {
    error: error,
    message: formatErrorMessage(error),
    details: getErrorDetails(error),
    severity: getErrorSeverity(error),
    retryable: isRetryableError(error),
    context,
    action,
    metadata,
    timestamp: new Date().toISOString()
  }
}

/**
 * Logs error to console (and potentially to error reporting service)
 * @param {Error|Object} error - The error to log
 * @param {Object} context - Additional context information
 */
export function logError(error, context = {}) {
  const errorObject = createErrorObject(error, { context })
  
  console.error('Error logged:', {
    message: errorObject.message,
    severity: errorObject.severity,
    retryable: errorObject.retryable,
    context: errorObject.context,
    details: errorObject.details
  })

  // TODO: Integrate with error reporting service (e.g., Sentry, LogRocket)
  // Example:
  // if (window.Sentry) {
  //   window.Sentry.captureException(error, { extra: context })
  // }
}

/**
 * Handles API errors with consistent formatting
 * @param {Error} error - The API error
 * @param {Object} options - Error handling options
 * @returns {Object} Formatted error response
 */
export function handleApiError(error, options = {}) {
  const {
    defaultMessage = 'Failed to load data',
    showNotification = false,
    logError: shouldLog = true
  } = options

  const formattedError = createErrorObject(error, {
    context: 'API Request',
    action: 'fetch'
  })

  if (shouldLog) {
    logError(error, { type: 'API', ...options })
  }

  // TODO: Show notification if enabled
  // if (showNotification) {
  //   showNotification(formattedError.message, 'error')
  // }

  return formattedError
}
