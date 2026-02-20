import React, { useState, useEffect, useRef } from 'react'
import axios from 'axios'
import DateRangePicker from './DateRangePicker'
import FilterDropdown from './FilterDropdown'
import { getFilterTooltip, getFilterFullLabel, getFilterSummary, trackFilterUsage } from '../utils/filterUtils'
import './FilterBar.css'
import { API_BASE_URL, TIMEOUTS } from '../config.js'

function FilterBar({
  onFilterChange,
  onTenantChange,
  dateRange: propDateRange,
  monthRange: propMonthRange,
  selectedTenant,
  showTenant = false,
  tenantRequired = false
}) {
  const [activeFilter, setActiveFilter] = useState('last-1-week')
  const [showTenantDropdown, setShowTenantDropdown] = useState(false)
  const [filterOptions, setFilterOptions] = useState({
    tenants: []
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [hoveredFilter, setHoveredFilter] = useState(null)
  const filterBarRef = useRef(null)
  const segmentButtonsRef = useRef([])

  // Fetch filter options on mount
  useEffect(() => {
    let retries = 0
    const MAX_RETRIES = 3

    const fetchFilterOptions = async () => {
      try {
        const response = await axios.get(`${API_BASE_URL}/api/filter-options`, {
          timeout: TIMEOUTS.FILTER
        })
        if (response.data) {
          const hospitals = response.data.hospitals || response.data.locations || []
          setFilterOptions(prev => ({
            ...prev,
            tenants: hospitals
          }))
        }
      } catch (error) {
        console.error('Error fetching filter options:', error)
        if (retries < MAX_RETRIES) {
          retries++
          setTimeout(fetchFilterOptions, 2000 * retries)
        }
      }
    }
    fetchFilterOptions()
  }, [])

  const normalizedTenant = selectedTenant && selectedTenant.trim() ? selectedTenant.trim() : null
  const normalizeTenantOptions = (value) => {
    if (Array.isArray(value)) return value
    if (typeof value !== 'string') return []
    const trimmed = value.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
      const inner = trimmed.slice(1, -1)
      return inner
        .split(',')
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean)
    }
    if (trimmed.includes(',')) {
      return trimmed.split(',').map((item) => item.trim()).filter(Boolean)
    }
    return [trimmed]
  }
  const tenantOptions = normalizeTenantOptions(filterOptions.tenants)
  const tenantDropdownOptions = ['all', ...tenantOptions].filter((value, index, arr) => arr.indexOf(value) === index)

  // Sync activeFilter with dateRange/monthRange props
  useEffect(() => {
    if (!propDateRange && !propMonthRange) {
      setActiveFilter('all-time')
    } else if (propDateRange && !propMonthRange) {
      // Detect if the current date range matches the 7-day default
      const endDate = new Date()
      const startDate = new Date()
      startDate.setDate(startDate.getDate() - 7)
      const expectedStart = startDate.toISOString().split('T')[0]
      const expectedEnd = endDate.toISOString().split('T')[0]
      if (propDateRange.start === expectedStart && propDateRange.end === expectedEnd) {
        setActiveFilter('last-1-week')
      }
    }
  }, [propDateRange, propMonthRange])

  useEffect(() => {
    if (!showTenant) {
      setShowTenantDropdown(false)
    }
  }, [showTenant])

  const handleFilterClick = (filterId) => {
    if (filterId === 'clear') {
      setActiveFilter('last-1-week')
      setShowTenantDropdown(false)
      if (onFilterChange) {
        onFilterChange({ type: 'clear' })
      }
    } else if (filterId === 'tenant') {
      setShowTenantDropdown(!showTenantDropdown)
    } else {
      setActiveFilter(filterId)
      trackFilterUsage(filterId)
      if (onFilterChange) {
        onFilterChange({ type: filterId })
      }
    }
  }

  // Keyboard navigation for filter buttons
  const handleKeyDown = (e, filterId, index) => {
    const buttons = segmentButtonsRef.current
    let nextIndex = index

    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        e.preventDefault()
        nextIndex = (index + 1) % buttons.length
        buttons[nextIndex]?.focus()
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        e.preventDefault()
        nextIndex = index <= 0 ? buttons.length - 1 : index - 1
        buttons[nextIndex]?.focus()
        break
      case 'Home':
        e.preventDefault()
        buttons[0]?.focus()
        break
      case 'End':
        e.preventDefault()
        buttons[buttons.length - 1]?.focus()
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        handleFilterClick(filterId)
        break
      case 'Escape':
        e.preventDefault()
        if (showTenantDropdown) {
          setShowTenantDropdown(false)
        }
        break
      default:
        break
    }
  }

  // Get filter summary text
  const filterSummary = getFilterSummary({
    filterType: activeFilter,
    dateRange: propDateRange,
    tenant: selectedTenant
  })

  const handleTenantSelect = (value) => {
    if (onTenantChange) {
      onTenantChange(value)
    }
  }

  const handleDateRangeChange = (range) => {
    if (range) {
      setActiveFilter('')
    }
    if (onFilterChange) {
      onFilterChange({ type: 'date-range', range })
    }
  }

  const handleMonthRangeChange = (range) => {
    if (range) {
      setActiveFilter('')
    }
    if (onFilterChange) {
      onFilterChange({ type: 'month-range', range })
    }
  }

  const filterButtons = [
    { id: 'last-1-week', label: '1W', fullLabel: '1 Week' },
    { id: 'last-1-month', label: '1M', fullLabel: '1 Month' },
    { id: 'last-1-year', label: '1Y', fullLabel: '1 Year' },
    { id: 'all-time', label: 'All', fullLabel: 'All Time' }
  ]

  return (
    <div 
      className="filter-bar" 
      id="filters" 
      role="region" 
      aria-label="Filter controls"
      ref={filterBarRef}
    >
      {filterSummary !== 'No filters applied' && (
        <div className="filter-bar-summary">
          <span className="filter-bar-summary-label">Showing:</span>
          <span className="filter-bar-summary-value">{filterSummary}</span>
        </div>
      )}
      
      {loading && (
        <div className="filter-bar-loading">
          Applying filters...
        </div>
      )}
      
      {error && (
        <div className="filter-bar-error">
          <span className="filter-bar-error-icon">⚠</span>
          {error}
        </div>
      )}

      <div className="filter-segment-group" role="group" aria-label="Time period">
        {filterButtons.map((filter, index) => {
          const isActive = activeFilter === filter.id
          const tooltip = getFilterTooltip(filter.id)
          
          return (
            <button
              key={filter.id}
              ref={(el) => { segmentButtonsRef.current[index] = el }}
              className={`filter-segment-btn ${isActive ? 'active' : ''}`}
              onClick={() => handleFilterClick(filter.id)}
              onKeyDown={(e) => handleKeyDown(e, filter.id, index)}
              onMouseEnter={() => setHoveredFilter(filter.id)}
              onMouseLeave={() => setHoveredFilter(null)}
              aria-label={`Filter: ${filter.fullLabel}`}
              aria-pressed={isActive}
              aria-describedby={hoveredFilter === filter.id ? `tooltip-${filter.id}` : undefined}
              type="button"
              title={tooltip}
            >
              {filter.label}
              {hoveredFilter === filter.id && (
                <span 
                  className="filter-segment-tooltip" 
                  id={`tooltip-${filter.id}`}
                  role="tooltip"
                >
                  {tooltip}
                </span>
              )}
              {isActive && <span className="filter-badge" aria-hidden="true">●</span>}
            </button>
          )
        })}
        <div className="filter-segment-divider" aria-hidden="true" />
        <DateRangePicker
          onDateRangeChange={handleDateRangeChange}
          onMonthRangeChange={handleMonthRangeChange}
          segmented={true}
        />
      </div>
      {showTenant && (
        <div className="filter-dropdown-wrapper">
          <button
            className={`filter-btn ${selectedTenant ? 'active' : ''}`}
            onClick={() => handleFilterClick('tenant')}
            aria-label={`Filter by tenant${selectedTenant ? `: ${selectedTenant === 'all' ? 'All' : selectedTenant}` : ''}`}
            aria-expanded={showTenantDropdown}
            aria-haspopup="listbox"
            type="button"
          >
            Tenant {selectedTenant ? `(${selectedTenant === 'all' ? 'All' : selectedTenant})` : ''}
          </button>
          {showTenantDropdown && (
            <FilterDropdown
              label="Tenant"
              options={tenantDropdownOptions}
              selectedValue={selectedTenant}
              onSelect={handleTenantSelect}
              isOpen={showTenantDropdown}
              onToggle={setShowTenantDropdown}
              clearLabel="Select Tenant"
              formatOption={(option) => option === 'all' ? 'All Tenants' : option}
            />
          )}
        </div>
      )}
    </div>
  )
}

export default FilterBar
