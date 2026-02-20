import React from 'react'
import './Card.css'

function Card({
  children,
  title,
  subtitle,
  className = '',
  headerAction,
  loading = false,
  empty = false,
  emptyState
}) {
  return (
    <div className={`card ${className}`}>
      {title && (
        <div className="card-header">
          <div className="card-title-group">
            <h3 className="card-title">{title}</h3>
            {subtitle && <span className="card-subtitle">{subtitle}</span>}
          </div>
          {headerAction && <div className="card-header-action">{headerAction}</div>}
        </div>
      )}
      <div className="card-content">
        {loading ? (
          <div className="card-loading">Loading...</div>
        ) : empty && emptyState ? (
          emptyState
        ) : (
          children
        )}
      </div>
    </div>
  )
}

export default Card
