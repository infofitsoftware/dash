import React from 'react'
import './SkipNavigation.css'

function SkipNavigation({ links = [] }) {
  if (!links || links.length === 0) {
    return null
  }

  const handleSkip = (e, targetId) => {
    e.preventDefault()
    const target = document.getElementById(targetId)
    if (target) {
      target.focus()
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <nav className="skip-navigation" aria-label="Skip navigation links">
      <ul className="skip-navigation-list">
        {links.map((link) => (
          <li key={link.id}>
            <a
              href={`#${link.id}`}
              className="skip-navigation-link"
              onClick={(e) => handleSkip(e, link.id)}
            >
              {link.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default SkipNavigation
