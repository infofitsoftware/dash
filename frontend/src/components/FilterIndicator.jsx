import React from 'react'
import { formatDateRange } from '../utils/filterUtils'
import './FilterIndicator.css'

function FilterIndicator({ dateRange, monthRange, practitioner, program, location, recordCount, onClear }) {
  const hasFilters = dateRange || monthRange || practitioner || program || location

  if (!hasFilters) return null

  const filterCount = [
    dateRange,
    monthRange,
    practitioner,
    program,
    location
  ].filter(Boolean).length

  return (
    <div className="filter-indicator">
      <div className="filter-indicator-header">
        <span className="filter-indicator-title">
          <span className="filter-icon" aria-hidden="true"></span>
          Active Filters
          {filterCount > 0 && (
            <span className="filter-badge" aria-label={`${filterCount} active filter${filterCount !== 1 ? 's' : ''}`}>
              {filterCount}
            </span>
          )}
          {recordCount !== null && recordCount > 0 && (
            <span className="record-count">{recordCount} records</span>
          )}
        </span>
        {onClear && hasFilters && (
          <button 
            className="clear-all-filters-btn" 
            onClick={() => onClear('all')}
            aria-label="Clear all filters"
          >
            Clear All
          </button>
        )}
      </div>
      <div className="filter-tags" role="list">
        {dateRange && (
          <span className="filter-tag" role="listitem">
            <span className="filter-tag-label">Date:</span>
            <span className="filter-tag-value">{formatDateRange(dateRange.start, dateRange.end)}</span>
            {onClear && (
              <button 
                className="filter-tag-remove" 
                onClick={(e) => { e.stopPropagation(); onClear('date'); }}
                aria-label="Remove date filter"
              >
                ×
              </button>
            )}
          </span>
        )}
        {monthRange && (
          <span className="filter-tag" role="listitem">
            <span className="filter-tag-label">Month:</span>
            <span className="filter-tag-value">{monthRange.start} - {monthRange.end}</span>
            {onClear && (
              <button 
                className="filter-tag-remove" 
                onClick={(e) => { e.stopPropagation(); onClear('month'); }}
                aria-label="Remove month filter"
              >
                ×
              </button>
            )}
          </span>
        )}
        {practitioner && (
          <span className="filter-tag" role="listitem">
            <span className="filter-tag-label">Practitioner:</span>
            <span className="filter-tag-value">{practitioner}</span>
            {onClear && (
              <button 
                className="filter-tag-remove" 
                onClick={(e) => { e.stopPropagation(); onClear('practitioner'); }}
                aria-label="Remove practitioner filter"
              >
                ×
              </button>
            )}
          </span>
        )}
        {program && (
          <span className="filter-tag" role="listitem">
            <span className="filter-tag-label">Program:</span>
            <span className="filter-tag-value">{program}</span>
            {onClear && (
              <button 
                className="filter-tag-remove" 
                onClick={(e) => { e.stopPropagation(); onClear('program'); }}
                aria-label="Remove program filter"
              >
                ×
              </button>
            )}
          </span>
        )}
        {location && (
          <span className="filter-tag" role="listitem">
            <span className="filter-tag-label">Tenant:</span>
            <span className="filter-tag-value">{location}</span>
            {onClear && (
              <button 
                className="filter-tag-remove" 
                onClick={(e) => { e.stopPropagation(); onClear('location'); }}
                aria-label="Remove tenant filter"
              >
                ×
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  )
}

export default FilterIndicator
