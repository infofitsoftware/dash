import React, { useState, useRef, useEffect, useMemo } from 'react'
import { debounce } from '../utils/performance'
import './FilterDropdown.css'

function FilterDropdown({
  label,
  options,
  selectedValue,
  onSelect,
  isOpen,
  onToggle,
  formatOption,
  clearLabel,
  showClear = true,
  showSearch = false,
  optionsCount = null
}) {
  const dropdownRef = useRef(null)
  const searchInputRef = useRef(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const displayOption = formatOption || ((opt) => opt)
  const clearText = clearLabel || `All ${label}s`

  // Debounce search query
  useEffect(() => {
    const debounced = debounce((value) => {
      setDebouncedSearchQuery(value)
    }, 300)

    debounced(searchQuery)

    return () => {
      debounced.cancel?.()
    }
  }, [searchQuery])

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        onToggle(false)
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      // Focus search input when dropdown opens
      if (showSearch && searchInputRef.current) {
        setTimeout(() => searchInputRef.current?.focus(), 100)
      }
      return () => document.removeEventListener('mousedown', handleClickOutside)
    } else {
      // Clear search when dropdown closes
      setSearchQuery('')
    }
  }, [isOpen, onToggle, showSearch])

  // Filter options based on debounced search query
  const filteredOptions = useMemo(() => {
    if (!showSearch || !debouncedSearchQuery) return options
    const query = debouncedSearchQuery.toLowerCase()
    return options.filter(option => {
      const display = displayOption(option).toLowerCase()
      return display.includes(query)
    })
  }, [showSearch, debouncedSearchQuery, options, displayOption])

  const handleSelect = (value) => {
    onSelect(value)
    onToggle(false)
  }

  const handleClear = () => {
    onSelect(null)
    onToggle(false)
  }

  return (
    <div className="filter-dropdown-container" ref={dropdownRef}>
      <div className="filter-dropdown-header" onClick={() => onToggle(!isOpen)}>
        <span>{label}</span>
        <span className="dropdown-arrow">{isOpen ? '▲' : '▼'}</span>
      </div>
      {isOpen && (
        <div className="filter-dropdown-menu">
          {showSearch && (
            <div className="filter-dropdown-search">
              <input
                ref={searchInputRef}
                type="text"
                className="filter-dropdown-search-input"
                placeholder={`Search ${label.toLowerCase()}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label={`Search ${label.toLowerCase()}`}
              />
            </div>
          )}
          <div className="filter-dropdown-options">
            {filteredOptions && filteredOptions.length > 0 ? (
              <>
                {showClear && (
                  <div className="filter-option" onClick={handleClear}>
                    <span className={selectedValue === null ? 'selected' : ''}>{clearText}</span>
                    {optionsCount !== null && (
                      <span className="filter-dropdown-option-count">{optionsCount}</span>
                    )}
                  </div>
                )}
                {filteredOptions.map((option, index) => (
                  <div
                    key={index}
                    className={`filter-option ${selectedValue === option ? 'selected' : ''}`}
                    onClick={() => handleSelect(option)}
                    title={displayOption(option)}
                    role="option"
                    aria-selected={selectedValue === option}
                  >
                    {displayOption(option)}
                  </div>
                ))}
              </>
            ) : (
              <div className="filter-option disabled">
                {showSearch && searchQuery ? `No results for "${searchQuery}"` : 'No options available'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default FilterDropdown

