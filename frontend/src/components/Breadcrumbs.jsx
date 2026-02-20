import React from 'react'
import './Breadcrumbs.css'

function Breadcrumbs({ items = [] }) {
  if (!items || items.length === 0) {
    return null
  }

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      <ol className="breadcrumbs-list">
        {items.map((item, index) => {
          const isLast = index === items.length - 1
          
          return (
            <li key={index} className="breadcrumbs-item">
              {!isLast ? (
                <>
                  <a
                    href={item.href || '#'}
                    className="breadcrumbs-link"
                    onClick={(e) => {
                      if (item.onClick) {
                        e.preventDefault()
                        item.onClick()
                      }
                    }}
                  >
                    {item.icon && <span className="breadcrumbs-icon">{item.icon}</span>}
                    <span className="breadcrumbs-label">{item.label}</span>
                  </a>
                  <span className="breadcrumbs-separator" aria-hidden="true">
                    <svg width="6" height="6" viewBox="0 0 6 6" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M2 1L4 3L2 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </span>
                </>
              ) : (
                <span className="breadcrumbs-current" aria-current="page">
                  {item.icon && <span className="breadcrumbs-icon">{item.icon}</span>}
                  <span className="breadcrumbs-label">{item.label}</span>
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

export default Breadcrumbs
