import React, { useState, useEffect, useMemo } from 'react'
import { debounce } from '../utils/performance'
import './Sidebar.css'

// SVG Icons as components for a futuristic look
const icons = {
  collapse: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18"/>
      <line x1="6" y1="6" x2="18" y2="18"/>
    </svg>
  ),
  expand: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="6" y1="9" x2="12" y2="15"/>
      <line x1="12" y1="9" x2="6" y2="15"/>
    </svg>
  ),
  dashboard: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="3" width="7" height="7" rx="1"/>
      <rect x="14" y="14" width="7" height="7" rx="1"/>
      <rect x="3" y="14" width="7" height="7" rx="1"/>
    </svg>
  ),
  audit: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
      <path d="m9 12 2 2 4-4"/>
    </svg>
  ),
  patientService: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
    </svg>
  ),
  delivery: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
    </svg>
  ),
  practitioner: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
      <circle cx="12" cy="7" r="4"/>
    </svg>
  ),
  unsigned: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
      <polyline points="14 2 14 8 20 8"/>
      <circle cx="12" cy="15" r="2"/>
    </svg>
  ),
  weekly: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
      <line x1="16" y1="2" x2="16" y2="6"/>
      <line x1="8" y1="2" x2="8" y2="6"/>
      <line x1="3" y1="10" x2="21" y2="10"/>
      <polyline points="7 16 10 13 13 15 17 11"/>
    </svg>
  ),
  adoption: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
      <circle cx="9" cy="7" r="4"/>
      <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
      <line x1="19" y1="8" x2="19" y2="14"/>
      <line x1="22" y1="11" x2="16" y2="11"/>
    </svg>
  )
}

function Sidebar({ activeSection, onSectionChange }) {
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('')
  const [isMobileOpen, setIsMobileOpen] = useState(false)

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery)
    }, 300)

    return () => {
      clearTimeout(timer)
    }
  }, [searchQuery])

  // Load collapsed state from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('sidebar-collapsed')
    if (saved !== null) {
      const collapsed = saved === 'true'
      setIsCollapsed(collapsed)
      // Set body class immediately
      if (collapsed) {
        document.body.classList.add('sidebar-collapsed')
      }
    }
  }, [])

  // Save collapsed state to localStorage and update body class
  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', isCollapsed.toString())
    if (isCollapsed) {
      document.body.classList.add('sidebar-collapsed')
    } else {
      document.body.classList.remove('sidebar-collapsed')
    }
    // Cleanup on unmount
    return () => {
      document.body.classList.remove('sidebar-collapsed')
    }
  }, [isCollapsed])

  const navigationItems = [
    { id: 'dashboard', label: 'Overview', icon: icons.dashboard, helper: 'Main dashboard overview' },
    { id: 'audit', label: 'Audit Trail', icon: icons.audit, helper: 'View audit trail logs' },
    { id: 'app-usage', label: 'App Usage', icon: icons.patientService, helper: 'Shows how customers access Bells Virtual Scribe across different applications.' },
    { id: 'practitioner', label: 'Practitioners', icon: icons.practitioner, helper: 'Practitioner analytics' },
    { id: 'unsigned', label: 'Pending Notes', icon: icons.unsigned, helper: 'View pending notes' },
    { id: 'weekly', label: 'Weekly Reports', icon: icons.weekly, helper: 'Weekly report analytics' }
  ]

  // Filter navigation items based on debounced search query
  const filteredItems = useMemo(() => {
    if (!debouncedSearchQuery.trim()) return navigationItems
    const query = debouncedSearchQuery.toLowerCase()
    return navigationItems.filter(item =>
      item.label.toLowerCase().includes(query) ||
      item.id.toLowerCase().includes(query)
    )
  }, [debouncedSearchQuery, navigationItems])

  const handleToggleCollapse = () => {
    setIsCollapsed(!isCollapsed)
  }

  const handleMobileToggle = () => {
    setIsMobileOpen(!isMobileOpen)
  }

  const handleMobileClose = () => {
    setIsMobileOpen(false)
  }

  // Close mobile menu when section changes
  const handleSectionChange = (sectionId) => {
    onSectionChange(sectionId)
    setIsMobileOpen(false)
  }

  // Close mobile menu on escape key
  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape' && isMobileOpen) {
        setIsMobileOpen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isMobileOpen])

  const handleKeyDown = (e, itemId) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSectionChange(itemId)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const currentIndex = navigationItems.findIndex(r => r.id === itemId)
      const nextIndex = e.key === 'ArrowDown' 
        ? (currentIndex + 1) % navigationItems.length
        : (currentIndex - 1 + navigationItems.length) % navigationItems.length
      onSectionChange(navigationItems[nextIndex].id)
      // Focus the next item
      const nextButton = document.querySelector(`[data-section-id="${navigationItems[nextIndex].id}"]`)
      if (nextButton) nextButton.focus()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setSearchQuery('')
    }
  }

  return (
    <>
      {/* Mobile Menu Toggle Button */}
      <button
        className="mobile-menu-toggle"
        onClick={handleMobileToggle}
        aria-label="Toggle navigation menu"
        aria-expanded={isMobileOpen}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          {isMobileOpen ? (
            <>
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </>
          ) : (
            <>
              <line x1="3" y1="12" x2="21" y2="12"/>
              <line x1="3" y1="6" x2="21" y2="6"/>
              <line x1="3" y1="18" x2="21" y2="18"/>
            </>
          )}
        </svg>
      </button>

      {/* Mobile Overlay */}
      <div 
        className={`sidebar-overlay ${isMobileOpen ? 'open' : ''}`}
        onClick={handleMobileClose}
        aria-hidden="true"
      />

      <div className={`sidebar ${isCollapsed ? 'sidebar-collapsed' : ''} ${isMobileOpen ? 'open' : ''}`}>
      {/* Logo Section */}
      <div className="sidebar-logo">
        <div className="logo-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2L2 7l10 5 10-5-10-5z"/>
            <path d="M2 17l10 5 10-5"/>
            <path d="M2 12l10 5 10-5"/>
          </svg>
        </div>
        {!isCollapsed && (
          <div className="logo-text">
            <span className="logo-title">BVS Dashboard</span>
            <span className="logo-subtitle">Analytics Platform</span>
          </div>
        )}
        <button 
          className="sidebar-toggle-btn"
          onClick={handleToggleCollapse}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? icons.expand : icons.collapse}
        </button>
      </div>

      {/* Search Bar (only when not collapsed) */}
      {!isCollapsed && (
        <div className="sidebar-search">
          <label htmlFor="sidebar-search-input" className="sr-only">Search navigation</label>
          <input
            id="sidebar-search-input"
            type="text"
            className="sidebar-search-input"
            placeholder="Search navigation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setSearchQuery('')
                e.currentTarget.blur()
              }
            }}
            aria-label="Search navigation items"
            aria-autocomplete="list"
          />
        </div>
      )}

      {/* Navigation Section - Single menu with all items */}
      {filteredItems.length > 0 && (
        <div className="sidebar-section">
          {!isCollapsed && (
            <h3 className="sidebar-heading">
              <span className="heading-line"></span>
              Navigation
            </h3>
          )}
          <ul className="sidebar-menu" role="list">
            {filteredItems.map((item) => (
              <li key={item.id} role="listitem">
                <button
                  className={`sidebar-item ${activeSection === item.id ? 'active' : ''}`}
                  onClick={() => handleSectionChange(item.id)}
                  onKeyDown={(e) => handleKeyDown(e, item.id)}
                  title={isCollapsed ? item.label : (item.helper || item.label)}
                  data-section-id={item.id}
                  aria-label={item.label}
                  aria-current={activeSection === item.id ? 'page' : undefined}
                  aria-describedby={item.helper ? `sidebar-help-${item.id}` : undefined}
                  type="button"
                >
                  <span className="sidebar-icon" aria-hidden="true">{item.icon}</span>
                  {!isCollapsed && <span className="sidebar-label">{item.label}</span>}
                  {activeSection === item.id && !isCollapsed && (
                    <span className="active-indicator" aria-hidden="true"></span>
                  )}
                  {item.helper && (
                    <span id={`sidebar-help-${item.id}`} className="sr-only">{item.helper}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

    </div>
    </>
  )
}

export default Sidebar
