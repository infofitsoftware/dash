import React from 'react'
import ErrorState from './ErrorState'

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { 
      hasError: false, 
      error: null,
      errorInfo: null 
    }
  }

  static getDerivedStateFromError(error) {
    // Update state so the next render will show the fallback UI
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    // Log error to console or error reporting service
    console.error('ErrorBoundary caught an error:', error, errorInfo)
    this.setState({
      error,
      errorInfo
    })

    // You can also log the error to an error reporting service here
    // Example: logErrorToService(error, errorInfo)
  }

  handleReset = () => {
    this.setState({ 
      hasError: false, 
      error: null,
      errorInfo: null 
    })
  }

  handleReload = () => {
    window.location.reload()
  }

  render() {
    if (this.state.hasError) {
      const { 
        fallback = null,
        showDetails = false,
        onError = null
      } = this.props

      // Call custom error handler if provided
      if (onError) {
        onError(this.state.error, this.state.errorInfo)
      }

      // Use custom fallback if provided
      if (fallback) {
        return fallback(this.state.error, this.state.errorInfo, this.handleReset)
      }

      // Default error UI
      return (
        <ErrorState
          error={this.state.error}
          title="Application Error"
          message="Something went wrong in this component. Please try refreshing the page."
          variant="critical"
          onRetry={this.handleReset}
          onGoBack={() => window.history.back()}
          onContactSupport={() => {
            // Implement contact support logic
            console.log('Contact support clicked')
          }}
          showDetails={showDetails}
          size="lg"
        />
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary
