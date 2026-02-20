/**
 * Filter Utilities
 * Functions for filter state management, validation, and formatting
 */

/**
 * Calculate date range for quick filters
 */
export function getDateRangeForFilter(filterType) {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  
  const startDate = new Date()
  startDate.setHours(0, 0, 0, 0)

  switch (filterType) {
    case 'last-1-week':
      startDate.setDate(startDate.getDate() - 7)
      break
    case 'last-1-month':
      startDate.setMonth(startDate.getMonth() - 1)
      break
    case 'last-1-year':
      startDate.setFullYear(startDate.getFullYear() - 1)
      break
    case 'all-time':
      // Return null to indicate all time
      return null
    default:
      startDate.setDate(startDate.getDate() - 7)
  }

  return {
    start: startDate.toISOString().split('T')[0],
    end: today.toISOString().split('T')[0]
  }
}

/**
 * Format date range for display
 */
export function formatDateRange(start, end) {
  if (!start || !end) return 'All time'
  
  const startDate = new Date(start)
  const endDate = new Date(end)
  
  const startFormatted = startDate.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric',
    year: startDate.getFullYear() !== endDate.getFullYear() ? 'numeric' : undefined
  })
  
  const endFormatted = endDate.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric',
    year: 'numeric'
  })
  
  return `${startFormatted} - ${endFormatted}`
}

/**
 * Get tooltip text for filter
 */
export function getFilterTooltip(filterType) {
  const dateRange = getDateRangeForFilter(filterType)
  
  if (!dateRange) {
    return 'Show all available data'
  }
  
  const formatted = formatDateRange(dateRange.start, dateRange.end)
  
  switch (filterType) {
    case 'last-1-week':
      return `Last 7 days: ${formatted}`
    case 'last-1-month':
      return `Last 30 days: ${formatted}`
    case 'last-1-year':
      return `Last 365 days: ${formatted}`
    default:
      return formatted
  }
}

/**
 * Get full label for filter (for hover/accessibility)
 */
export function getFilterFullLabel(filterType) {
  switch (filterType) {
    case 'last-1-week':
      return '1 Week'
    case 'last-1-month':
      return '1 Month'
    case 'last-1-year':
      return '1 Year'
    case 'all-time':
      return 'All Time'
    default:
      return filterType
  }
}

/**
 * Validate date range
 */
export function validateDateRange(start, end, maxDays = 365) {
  if (!start || !end) {
    return { valid: false, error: 'Both start and end dates are required' }
  }

  const startDate = new Date(start)
  const endDate = new Date(end)
  const today = new Date()
  today.setHours(23, 59, 59, 999)

  if (isNaN(startDate.getTime())) {
    return { valid: false, error: 'Invalid start date' }
  }

  if (isNaN(endDate.getTime())) {
    return { valid: false, error: 'Invalid end date' }
  }

  if (startDate > endDate) {
    return { valid: false, error: 'Start date must be before end date' }
  }

  if (endDate > today) {
    return { valid: false, error: 'End date cannot be in the future' }
  }

  const daysDiff = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24))
  if (daysDiff > maxDays) {
    return { 
      valid: false, 
      error: `Date range cannot exceed ${maxDays} days. Selected range: ${daysDiff} days` 
    }
  }

  return { valid: true, error: null }
}

/**
 * Get preset date ranges
 */
export function getPresetDateRanges() {
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  yesterday.setHours(0, 0, 0, 0)
  
  const last7Days = new Date(today)
  last7Days.setDate(last7Days.getDate() - 7)
  last7Days.setHours(0, 0, 0, 0)
  
  const last30Days = new Date(today)
  last30Days.setDate(last30Days.getDate() - 30)
  last30Days.setHours(0, 0, 0, 0)
  
  const thisMonthStart = new Date(today.getFullYear(), today.getMonth(), 1)
  thisMonthStart.setHours(0, 0, 0, 0)
  
  const lastMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1)
  lastMonthStart.setHours(0, 0, 0, 0)
  const lastMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0)
  lastMonthEnd.setHours(23, 59, 59, 999)
  
  const thisYearStart = new Date(today.getFullYear(), 0, 1)
  thisYearStart.setHours(0, 0, 0, 0)
  
  const lastYearStart = new Date(today.getFullYear() - 1, 0, 1)
  lastYearStart.setHours(0, 0, 0, 0)
  const lastYearEnd = new Date(today.getFullYear() - 1, 11, 31)
  lastYearEnd.setHours(23, 59, 59, 999)

  return [
    {
      label: 'Today',
      start: today.toISOString().split('T')[0],
      end: today.toISOString().split('T')[0]
    },
    {
      label: 'Yesterday',
      start: yesterday.toISOString().split('T')[0],
      end: yesterday.toISOString().split('T')[0]
    },
    {
      label: 'Last 7 days',
      start: last7Days.toISOString().split('T')[0],
      end: today.toISOString().split('T')[0]
    },
    {
      label: 'Last 30 days',
      start: last30Days.toISOString().split('T')[0],
      end: today.toISOString().split('T')[0]
    },
    {
      label: 'This Month',
      start: thisMonthStart.toISOString().split('T')[0],
      end: today.toISOString().split('T')[0]
    },
    {
      label: 'Last Month',
      start: lastMonthStart.toISOString().split('T')[0],
      end: lastMonthEnd.toISOString().split('T')[0]
    },
    {
      label: 'This Year',
      start: thisYearStart.toISOString().split('T')[0],
      end: today.toISOString().split('T')[0]
    },
    {
      label: 'Last Year',
      start: lastYearStart.toISOString().split('T')[0],
      end: lastYearEnd.toISOString().split('T')[0]
    }
  ]
}

/**
 * Save filter state to localStorage
 */
export function saveFilterStateToLocalStorage(filterState) {
  try {
    localStorage.setItem('dashboard_filters', JSON.stringify(filterState))
  } catch (error) {
    console.error('Error saving filter state to localStorage:', error)
  }
}

/**
 * Load filter state from localStorage
 */
export function loadFilterStateFromLocalStorage() {
  try {
    const saved = localStorage.getItem('dashboard_filters')
    return saved ? JSON.parse(saved) : null
  } catch (error) {
    console.error('Error loading filter state from localStorage:', error)
    return null
  }
}

/**
 * Save filter state to URL parameters
 */
export function saveFilterStateToURL(filterState) {
  const params = new URLSearchParams()
  
  if (filterState.dateRange) {
    params.set('start_date', filterState.dateRange.start)
    params.set('end_date', filterState.dateRange.end)
  }
  
  if (filterState.tenant && filterState.tenant !== 'all') {
    params.set('tenant', filterState.tenant)
  }
  
  if (filterState.filterType) {
    params.set('filter', filterState.filterType)
  }
  
  const newURL = `${window.location.pathname}?${params.toString()}`
  window.history.pushState({}, '', newURL)
}

/**
 * Load filter state from URL parameters
 */
export function loadFilterStateFromURL() {
  const params = new URLSearchParams(window.location.search)
  
  const state = {}
  
  const startDate = params.get('start_date')
  const endDate = params.get('end_date')
  if (startDate && endDate) {
    state.dateRange = { start: startDate, end: endDate }
  }
  
  const tenant = params.get('tenant')
  if (tenant) {
    state.tenant = tenant
  }
  
  const filterType = params.get('filter')
  if (filterType) {
    state.filterType = filterType
  }
  
  return Object.keys(state).length > 0 ? state : null
}

/**
 * Get filter combination summary text
 */
export function getFilterSummary(filterState) {
  const parts = []
  
  if (filterState.filterType) {
    const label = getFilterFullLabel(filterState.filterType)
    parts.push(label)
  }
  
  if (filterState.dateRange) {
    parts.push(formatDateRange(filterState.dateRange.start, filterState.dateRange.end))
  }
  
  if (filterState.tenant && filterState.tenant !== 'all') {
    parts.push(`Tenant: ${filterState.tenant}`)
  }
  
  return parts.length > 0 ? parts.join(' • ') : 'No filters applied'
}

/**
 * Track filter usage for analytics
 */
export function trackFilterUsage(filterType) {
  try {
    const key = 'dashboard_filter_usage'
    const usage = JSON.parse(localStorage.getItem(key) || '{}')
    usage[filterType] = (usage[filterType] || 0) + 1
    usage.lastUsed = new Date().toISOString()
    localStorage.setItem(key, JSON.stringify(usage))
  } catch (error) {
    console.error('Error tracking filter usage:', error)
  }
}

/**
 * Get most used filters
 */
export function getMostUsedFilters(limit = 5) {
  try {
    const key = 'dashboard_filter_usage'
    const usage = JSON.parse(localStorage.getItem(key) || '{}')
    
    return Object.entries(usage)
      .filter(([key]) => key !== 'lastUsed')
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([filterType]) => filterType)
  } catch (error) {
    console.error('Error getting most used filters:', error)
    return []
  }
}
