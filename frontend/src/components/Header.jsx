import React from 'react'
import FilterBar from './FilterBar'
import Breadcrumbs from './Breadcrumbs'
import './Header.css'

function formatCost(cost) {
  if (cost === null || cost === undefined || Number.isNaN(cost)) return null
  if (cost >= 1) return `$${cost.toFixed(2)}`
  if (cost >= 0.01) return `$${cost.toFixed(4)}`
  return `$${cost.toFixed(6)}`
}

function formatBytes(bytes) {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return null
  if (bytes >= 1024 ** 4) return `${(bytes / (1024 ** 4)).toFixed(2)} TB`
  if (bytes >= 1024 ** 3) return `${(bytes / (1024 ** 3)).toFixed(2)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / (1024 ** 2)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${Math.round(bytes)} B`
}

const SECTION_NAMES = {
  'dashboard': 'Overview',
  'audit': 'Audit Trail',
  'app-usage': 'App Usage',
  'practitioner': 'Practitioners',
  'unsigned': 'Pending Notes',
  'weekly': 'Weekly Reports',
}

function Header({
  dateRange,
  monthRange,
  selectedTenant,
  showTenantFilter,
  tenantRequired,
  onFilterChange,
  onTenantChange,
  onClearFilters,
  athenaCostUsd,
  athenaBytesScanned,
  athenaQueries,
  lastRefreshed,
  activeSection,
  onSectionChange
}) {
  const getDateRangeLabel = () => {
    if (monthRange) {
      return `${monthRange.start} to ${monthRange.end}`
    }
    if (dateRange) {
      const start = new Date(dateRange.start)
      const end = new Date(dateRange.end)
      const diffDays = Math.round((end - start) / (1000 * 60 * 60 * 24))
      if (diffDays <= 8) return 'Last 7 Days'
      if (diffDays <= 32) return 'Last 30 Days'
      if (diffDays <= 366) return 'Last Year'
      return `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`
    }
    return 'All Time'
  }

  const getLastUpdatedLabel = () => {
    if (!lastRefreshed) return null
    const now = new Date()
    const diffMs = now - lastRefreshed
    const diffMinutes = Math.round(diffMs / 60000)
    if (diffMinutes < 1) return 'Updated just now'
    if (diffMinutes === 1) return 'Updated 1 minute ago'
    if (diffMinutes < 60) return `Updated ${diffMinutes} minutes ago`
    return `Updated at ${lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
  }

  const showCostPill = lastRefreshed !== null
  const costLabel = formatCost(athenaCostUsd)
  const bytesLabel = formatBytes(athenaBytesScanned)
  const lastUpdated = getLastUpdatedLabel()

  // Build breadcrumbs based on active section
  const breadcrumbItems = React.useMemo(() => {
    const items = [
      { label: 'Dashboard', href: '#', onClick: () => onSectionChange && onSectionChange('dashboard') }
    ]
    if (activeSection && activeSection !== 'dashboard') {
      items.push({ label: SECTION_NAMES[activeSection] || activeSection, icon: null })
    }
    return items
  }, [activeSection, onSectionChange])

  return (
    <header className="app-header" role="banner" id="navigation">
      <div className="header-left">
        <div className="header-title-group">
          <h1 className="header-page-title" id="page-title">Bells Virtual Scribe</h1>
          {activeSection && activeSection !== 'dashboard' && (
            <Breadcrumbs items={breadcrumbItems} />
          )}
          <span className="header-subtitle">
            {getDateRangeLabel()}
            {lastUpdated && (
              <>
                <span className="header-subtitle-divider">|</span>
                <span className="header-subtitle-updated">{lastUpdated}</span>
              </>
            )}
          </span>
        </div>
      </div>
      <div className="header-right">
        {activeSection && SECTION_NAMES[activeSection] && (
          <span className="header-section-name">{SECTION_NAMES[activeSection]}</span>
        )}
        <FilterBar
          dateRange={dateRange}
          monthRange={monthRange}
          selectedTenant={selectedTenant}
          showTenant={showTenantFilter}
          tenantRequired={tenantRequired}
          onFilterChange={onFilterChange}
          onTenantChange={onTenantChange}
        />
        <button 
          className="filter-clear-btn" 
          onClick={onClearFilters}
          aria-label="Clear all filters"
          type="button"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M10.5 3.5L3.5 10.5M3.5 3.5L10.5 10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <span className="sr-only">Clear all filters</span>
          Clear
        </button>
        {showCostPill && (
          <div className="header-cost-pill">
            <span className="cost-pill-icon">$</span>
            <span className="cost-pill-text">
              {costLabel}
              {bytesLabel && <span className="cost-pill-separator">|</span>}
              {bytesLabel && <span>{bytesLabel}</span>}
              {athenaQueries > 0 && <span className="cost-pill-separator">|</span>}
              {athenaQueries > 0 && <span>{athenaQueries} queries</span>}
            </span>
          </div>
        )}
      </div>
    </header>
  )
}

export default Header
