/**
 * Accessibility (A11y) Utilities
 * Provides consistent accessibility helpers across the application
 */

/**
 * Creates a unique ID for ARIA attributes
 * @param {string} prefix - Prefix for the ID
 * @returns {string} Unique ID
 */
export function createAriaId(prefix = 'a11y') {
  return `${prefix}-${Math.random().toString(36).substr(2, 9)}`
}

/**
 * Announces message to screen readers
 * @param {string} message - Message to announce
 * @param {string} priority - 'polite' | 'assertive' | 'off'
 */
export function announceToScreenReader(message, priority = 'polite') {
  const announcement = document.createElement('div')
  announcement.setAttribute('role', 'status')
  announcement.setAttribute('aria-live', priority)
  announcement.setAttribute('aria-atomic', 'true')
  announcement.className = 'sr-only'
  announcement.textContent = message
  
  document.body.appendChild(announcement)
  
  // Remove after announcement
  setTimeout(() => {
    document.body.removeChild(announcement)
  }, 1000)
}

/**
 * Focus trap for modals and dropdowns
 * @param {HTMLElement} container - Container element to trap focus within
 * @param {HTMLElement} initialFocus - Element to focus initially
 * @returns {Function} Cleanup function
 */
export function createFocusTrap(container, initialFocus = null) {
  if (!container) return () => {}

  const focusableSelectors = [
    'a[href]',
    'button:not([disabled])',
    'textarea:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(', ')

  const getFocusableElements = () => {
    return Array.from(container.querySelectorAll(focusableSelectors)).filter(
      el => el.offsetParent !== null // Visible elements only
    )
  }

  const handleTab = (e) => {
    if (e.key !== 'Tab') return

    const focusableElements = getFocusableElements()
    if (focusableElements.length === 0) {
      e.preventDefault()
      return
    }

    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]

    if (e.shiftKey) {
      // Shift + Tab
      if (document.activeElement === firstElement) {
        e.preventDefault()
        lastElement.focus()
      }
    } else {
      // Tab
      if (document.activeElement === lastElement) {
        e.preventDefault()
        firstElement.focus()
      }
    }
  }

  // Focus initial element
  if (initialFocus) {
    initialFocus.focus()
  } else {
    const focusableElements = getFocusableElements()
    if (focusableElements.length > 0) {
      focusableElements[0].focus()
    }
  }

  container.addEventListener('keydown', handleTab)

  // Return cleanup function
  return () => {
    container.removeEventListener('keydown', handleTab)
  }
}

/**
 * Manages focus restoration when closing modals/dropdowns
 * @param {HTMLElement} previousFocus - Element that had focus before opening
 * @returns {Function} Function to restore focus
 */
export function createFocusRestore(previousFocus = null) {
  const elementToRestore = previousFocus || document.activeElement

  return () => {
    if (elementToRestore && typeof elementToRestore.focus === 'function') {
      elementToRestore.focus()
    }
  }
}

/**
 * Checks if element is visible to screen readers
 * @param {HTMLElement} element - Element to check
 * @returns {boolean} True if visible
 */
export function isVisibleToScreenReader(element) {
  if (!element) return false

  const style = window.getComputedStyle(element)
  return (
    style.display !== 'none' &&
    style.visibility !== 'hidden' &&
    style.opacity !== '0' &&
    element.getAttribute('aria-hidden') !== 'true'
  )
}

/**
 * Gets accessible name for an element
 * @param {HTMLElement} element - Element to get name for
 * @returns {string} Accessible name
 */
export function getAccessibleName(element) {
  if (!element) return ''

  // Check aria-label first
  const ariaLabel = element.getAttribute('aria-label')
  if (ariaLabel) return ariaLabel

  // Check aria-labelledby
  const ariaLabelledBy = element.getAttribute('aria-labelledby')
  if (ariaLabelledBy) {
    const labelElement = document.getElementById(ariaLabelledBy)
    if (labelElement) return labelElement.textContent || labelElement.innerText
  }

  // Check for associated label
  const id = element.getAttribute('id')
  if (id) {
    const label = document.querySelector(`label[for="${id}"]`)
    if (label) return label.textContent || label.innerText
  }

  // Check for text content
  const textContent = element.textContent || element.innerText
  if (textContent && textContent.trim()) return textContent.trim()

  // Check for alt text (images)
  const alt = element.getAttribute('alt')
  if (alt) return alt

  // Check for title
  const title = element.getAttribute('title')
  if (title) return title

  return ''
}

/**
 * Validates color contrast ratio
 * @param {string} foreground - Foreground color (hex, rgb, etc.)
 * @param {string} background - Background color (hex, rgb, etc.)
 * @returns {Object} Contrast ratio and WCAG compliance
 */
export function checkColorContrast(foreground, background) {
  // Convert colors to RGB
  const getRGB = (color) => {
    if (color.startsWith('#')) {
      const hex = color.slice(1)
      const r = parseInt(hex.slice(0, 2), 16)
      const g = parseInt(hex.slice(2, 4), 16)
      const b = parseInt(hex.slice(4, 6), 16)
      return { r, g, b }
    }
    // Handle rgb/rgba strings
    const match = color.match(/\d+/g)
    if (match && match.length >= 3) {
      return {
        r: parseInt(match[0]),
        g: parseInt(match[1]),
        b: parseInt(match[2])
      }
    }
    return { r: 0, g: 0, b: 0 }
  }

  const getLuminance = (r, g, b) => {
    const [rs, gs, bs] = [r, g, b].map(val => {
      val = val / 255
      return val <= 0.03928 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs
  }

  const fg = getRGB(foreground)
  const bg = getRGB(background)

  const fgLum = getLuminance(fg.r, fg.g, fg.b)
  const bgLum = getLuminance(bg.r, bg.g, bg.b)

  const lighter = Math.max(fgLum, bgLum)
  const darker = Math.min(fgLum, bgLum)

  const ratio = (lighter + 0.05) / (darker + 0.05)

  return {
    ratio: ratio.toFixed(2),
    aa: ratio >= 4.5, // WCAG AA for normal text
    aaLarge: ratio >= 3, // WCAG AA for large text
    aaa: ratio >= 7, // WCAG AAA for normal text
    aaaLarge: ratio >= 4.5 // WCAG AAA for large text
  }
}

/**
 * Keyboard shortcut handler
 * @param {Object} shortcuts - Object mapping key combinations to handlers
 * @param {HTMLElement} element - Element to attach listeners to (default: document)
 * @returns {Function} Cleanup function
 */
export function createKeyboardShortcuts(shortcuts, element = document) {
  const handleKeyDown = (e) => {
    const key = e.key.toLowerCase()
    const ctrl = e.ctrlKey || e.metaKey
    const shift = e.shiftKey
    const alt = e.altKey

    // Build key string
    const parts = []
    if (ctrl) parts.push('ctrl')
    if (shift) parts.push('shift')
    if (alt) parts.push('alt')
    parts.push(key)

    const keyString = parts.join('+')
    const handler = shortcuts[keyString] || shortcuts[key]

    if (handler) {
      e.preventDefault()
      handler(e)
    }
  }

  element.addEventListener('keydown', handleKeyDown)

  return () => {
    element.removeEventListener('keydown', handleKeyDown)
  }
}

/**
 * Skip navigation link component data
 */
export const skipNavigationLinks = [
  { id: 'main-content', label: 'Skip to main content' },
  { id: 'navigation', label: 'Skip to navigation' },
  { id: 'filters', label: 'Skip to filters' }
]

/**
 * Common ARIA labels for reuse
 */
export const ariaLabels = {
  close: 'Close',
  open: 'Open',
  expand: 'Expand',
  collapse: 'Collapse',
  menu: 'Menu',
  search: 'Search',
  filter: 'Filter',
  sort: 'Sort',
  export: 'Export',
  refresh: 'Refresh',
  loading: 'Loading',
  error: 'Error',
  success: 'Success',
  warning: 'Warning',
  info: 'Information'
}
