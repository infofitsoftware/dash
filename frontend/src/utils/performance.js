/**
 * Performance Utilities
 * Functions for performance optimization, monitoring, and request management
 */

/**
 * Debounce function - delays execution until after wait time
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @param {boolean} immediate - Execute immediately on first call
 * @returns {Function} Debounced function
 */
export function debounce(func, wait = 300, immediate = false) {
  let timeout
  
  return function executedFunction(...args) {
    const later = () => {
      timeout = null
      if (!immediate) func(...args)
    }
    
    const callNow = immediate && !timeout
    
    clearTimeout(timeout)
    timeout = setTimeout(later, wait)
    
    if (callNow) func(...args)
  }
}

/**
 * Throttle function - limits execution to once per wait time
 * @param {Function} func - Function to throttle
 * @param {number} limit - Time limit in milliseconds
 * @returns {Function} Throttled function
 */
export function throttle(func, limit = 300) {
  let inThrottle
  
  return function(...args) {
    if (!inThrottle) {
      func.apply(this, args)
      inThrottle = true
      setTimeout(() => inThrottle = false, limit)
    }
  }
}

/**
 * Request cancellation manager
 * Tracks and cancels stale API requests
 */
export class RequestCanceller {
  constructor() {
    this.cancelTokens = new Map()
  }

  /**
   * Create a cancel token for a request
   * @param {string} key - Unique key for the request
   * @returns {Object} Cancel token and cancel function
   */
  createCancelToken(key) {
    // Cancel previous request with same key if exists
    this.cancel(key)

    const CancelToken = require('axios').CancelToken
    const source = CancelToken.source()

    this.cancelTokens.set(key, source)

    return {
      cancelToken: source.token,
      cancel: () => this.cancel(key)
    }
  }

  /**
   * Cancel a specific request
   * @param {string} key - Request key to cancel
   */
  cancel(key) {
    const source = this.cancelTokens.get(key)
    if (source) {
      source.cancel(`Request ${key} was cancelled`)
      this.cancelTokens.delete(key)
    }
  }

  /**
   * Cancel all pending requests
   */
  cancelAll() {
    this.cancelTokens.forEach((source, key) => {
      source.cancel(`Request ${key} was cancelled`)
    })
    this.cancelTokens.clear()
  }

  /**
   * Check if a request is pending
   * @param {string} key - Request key to check
   * @returns {boolean} True if request is pending
   */
  isPending(key) {
    return this.cancelTokens.has(key)
  }
}

/**
 * Performance monitoring
 * Tracks and reports performance metrics
 */
export class PerformanceMonitor {
  constructor() {
    this.metrics = {
      pageLoad: null,
      apiCalls: [],
      renderTimes: [],
      errors: []
    }
    this.observers = []
  }

  /**
   * Initialize performance monitoring
   */
  init() {
    // Track page load time
    if (typeof window !== 'undefined' && window.performance) {
      window.addEventListener('load', () => {
        const perfData = window.performance.timing
        this.metrics.pageLoad = perfData.loadEventEnd - perfData.navigationStart
      })

      // Track API call performance
      this.setupAPIMonitoring()

      // Track render performance
      this.setupRenderMonitoring()
    }
  }

  /**
   * Setup API call monitoring
   */
  setupAPIMonitoring() {
    // This would typically be done via axios interceptors
    // See axios interceptor setup in config or App.jsx
  }

  /**
   * Setup render performance monitoring
   */
  setupRenderMonitoring() {
    if (typeof window !== 'undefined' && window.PerformanceObserver) {
      try {
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.entryType === 'measure') {
              this.metrics.renderTimes.push({
                name: entry.name,
                duration: entry.duration,
                timestamp: Date.now()
              })
            }
          }
        })
        observer.observe({ entryTypes: ['measure'] })
        this.observers.push(observer)
      } catch (e) {
        console.warn('PerformanceObserver not supported', e)
      }
    }
  }

  /**
   * Track API call
   * @param {string} url - API endpoint
   * @param {number} duration - Request duration in ms
   * @param {boolean} success - Whether request succeeded
   */
  trackAPICall(url, duration, success = true) {
    this.metrics.apiCalls.push({
      url,
      duration,
      success,
      timestamp: Date.now()
    })

    // Keep only last 100 API calls
    if (this.metrics.apiCalls.length > 100) {
      this.metrics.apiCalls.shift()
    }
  }

  /**
   * Track render time
   * @param {string} component - Component name
   * @param {number} duration - Render duration in ms
   */
  trackRender(component, duration) {
    this.metrics.renderTimes.push({
      component,
      duration,
      timestamp: Date.now()
    })

    // Keep only last 50 render times
    if (this.metrics.renderTimes.length > 50) {
      this.metrics.renderTimes.shift()
    }
  }

  /**
   * Track error
   * @param {Error} error - Error object
   * @param {string} context - Error context
   */
  trackError(error, context = '') {
    this.metrics.errors.push({
      message: error.message,
      stack: error.stack,
      context,
      timestamp: Date.now()
    })

    // Keep only last 50 errors
    if (this.metrics.errors.length > 50) {
      this.metrics.errors.shift()
    }
  }

  /**
   * Get performance metrics
   * @returns {Object} Performance metrics
   */
  getMetrics() {
    return {
      ...this.metrics,
      averageAPIDuration: this.getAverageAPIDuration(),
      averageRenderTime: this.getAverageRenderTime(),
      errorRate: this.getErrorRate()
    }
  }

  /**
   * Get average API call duration
   * @returns {number} Average duration in ms
   */
  getAverageAPIDuration() {
    if (this.metrics.apiCalls.length === 0) return 0
    const total = this.metrics.apiCalls.reduce((sum, call) => sum + call.duration, 0)
    return total / this.metrics.apiCalls.length
  }

  /**
   * Get average render time
   * @returns {number} Average render time in ms
   */
  getAverageRenderTime() {
    if (this.metrics.renderTimes.length === 0) return 0
    const total = this.metrics.renderTimes.reduce((sum, render) => sum + render.duration, 0)
    return total / this.metrics.renderTimes.length
  }

  /**
   * Get error rate
   * @returns {number} Error rate as percentage
   */
  getErrorRate() {
    if (this.metrics.apiCalls.length === 0) return 0
    const failed = this.metrics.apiCalls.filter(call => !call.success).length
    return (failed / this.metrics.apiCalls.length) * 100
  }

  /**
   * Cleanup observers
   */
  cleanup() {
    this.observers.forEach(observer => observer.disconnect())
    this.observers = []
  }
}

/**
 * Create a singleton performance monitor instance
 */
export const performanceMonitor = new PerformanceMonitor()

// Note: lazyLoad function removed - use React.lazy directly in components

/**
 * Optimistic update helper
 * Updates UI immediately, then reverts if API call fails
 * @param {Function} updateFn - Function to update state optimistically
 * @param {Function} apiCall - API call function
 * @param {Function} revertFn - Function to revert state on error
 * @returns {Promise} Promise that resolves when update is complete
 */
export async function optimisticUpdate(updateFn, apiCall, revertFn = null) {
  // Apply optimistic update
  const previousState = updateFn()

  try {
    // Perform actual API call
    const result = await apiCall()
    return result
  } catch (error) {
    // Revert on error
    if (revertFn) {
      revertFn(previousState)
    }
    throw error
  }
}

/**
 * Measure performance of a function
 * @param {string} name - Name for the measurement
 * @param {Function} fn - Function to measure
 * @returns {Promise|*} Result of the function
 */
export async function measurePerformance(name, fn) {
  if (typeof window !== 'undefined' && window.performance) {
    performance.mark(`${name}-start`)
    
    const result = await fn()
    
    performance.mark(`${name}-end`)
    performance.measure(name, `${name}-start`, `${name}-end`)
    
    const measure = performance.getEntriesByName(name)[0]
    performanceMonitor.trackRender(name, measure.duration)
    
    // Cleanup marks
    performance.clearMarks(`${name}-start`)
    performance.clearMarks(`${name}-end`)
    performance.clearMeasures(name)
    
    return result
  }
  
  return fn()
}

/**
 * Check if user prefers reduced motion
 * @returns {boolean} True if user prefers reduced motion
 */
export function prefersReducedMotion() {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Intersection Observer for lazy loading
 * @param {HTMLElement} element - Element to observe
 * @param {Function} callback - Callback when element is visible
 * @param {Object} options - Intersection Observer options
 * @returns {Function} Cleanup function
 */
export function observeIntersection(element, callback, options = {}) {
  if (typeof window === 'undefined' || !window.IntersectionObserver) {
    // Fallback: execute immediately
    callback()
    return () => {}
  }

  const defaultOptions = {
    root: null,
    rootMargin: '50px',
    threshold: 0.1,
    ...options
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        callback(entry)
        observer.unobserve(element)
      }
    })
  }, defaultOptions)

  if (element) {
    observer.observe(element)
  }

  return () => {
    if (element) {
      observer.unobserve(element)
    }
    observer.disconnect()
  }
}

/**
 * Virtual scroll helper
 * Calculates visible items for virtual scrolling
 * @param {number} itemHeight - Height of each item
 * @param {number} containerHeight - Height of container
 * @param {number} scrollTop - Current scroll position
 * @param {number} totalItems - Total number of items
 * @param {number} overscan - Number of items to render outside viewport
 * @returns {Object} Visible range and offset
 */
export function calculateVirtualScroll(itemHeight, containerHeight, scrollTop, totalItems, overscan = 5) {
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan)
  const endIndex = Math.min(
    totalItems - 1,
    Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
  )
  const visibleCount = endIndex - startIndex + 1
  const offsetY = startIndex * itemHeight

  return {
    startIndex,
    endIndex,
    visibleCount,
    offsetY,
    totalHeight: totalItems * itemHeight
  }
}
