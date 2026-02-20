import React, { useEffect, useRef, useCallback } from 'react'
import { createFocusTrap } from '../utils/a11y'
import './Modal.css'

function Modal({ 
  isOpen, 
  onClose, 
  title, 
  children, 
  size = 'medium',
  footer,
  closeOnOverlayClick = true,
  closeOnEscape = true,
  showCloseButton = true
}) {
  const modalRef = useRef(null)
  const overlayRef = useRef(null)
  const closeButtonRef = useRef(null)
  const previousActiveElement = useRef(null)
  const modalStack = useRef(0)

  // Handle body scroll lock
  useEffect(() => {
    if (isOpen) {
      // Store current scroll position
      const scrollY = window.scrollY
      document.body.style.position = 'fixed'
      document.body.style.top = `-${scrollY}px`
      document.body.style.width = '100%'
      document.body.style.overflow = 'hidden'
      
      // Track modal stack
      modalStack.current += 1
      
      return () => {
        modalStack.current -= 1
        if (modalStack.current === 0) {
          // Restore scroll position
          const scrollY = document.body.style.top
          document.body.style.position = ''
          document.body.style.top = ''
          document.body.style.width = ''
          document.body.style.overflow = ''
          if (scrollY) {
            window.scrollTo(0, parseInt(scrollY || '0') * -1)
          }
        }
      }
    }
  }, [isOpen])

  // Focus trap and keyboard handling
  useEffect(() => {
    if (!isOpen || !modalRef.current) return

    // Store previous active element
    previousActiveElement.current = document.activeElement

    // Focus close button or first focusable element
    const focusElement = closeButtonRef.current || modalRef.current.querySelector(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    )
    
    if (focusElement) {
      focusElement.focus()
    }

    // Create focus trap
    const cleanupFocusTrap = createFocusTrap(modalRef.current, focusElement)

    // Handle Escape key
    const handleEscape = (e) => {
      if (closeOnEscape && e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }

    document.addEventListener('keydown', handleEscape)

    return () => {
      cleanupFocusTrap()
      document.removeEventListener('keydown', handleEscape)
      
      // Restore focus to previous element
      if (previousActiveElement.current && previousActiveElement.current.focus) {
        previousActiveElement.current.focus()
      }
    }
  }, [isOpen, onClose, closeOnEscape])

  // Handle overlay click
  const handleOverlayClick = useCallback((e) => {
    if (closeOnOverlayClick && e.target === overlayRef.current) {
      onClose()
    }
  }, [closeOnOverlayClick, onClose])

  // Handle modal body scroll - prevent overlay scroll when modal content is scrollable
  const handleModalContentWheel = useCallback((e) => {
    const modalBody = modalRef.current?.querySelector('.modal-body')
    if (!modalBody) return

    const { scrollTop, scrollHeight, clientHeight } = modalBody
    const isAtTop = scrollTop === 0
    const isAtBottom = scrollTop + clientHeight >= scrollHeight - 1

    // Prevent scroll propagation to overlay when at boundaries
    if ((isAtTop && e.deltaY < 0) || (isAtBottom && e.deltaY > 0)) {
      e.stopPropagation()
    }
  }, [])

  if (!isOpen) return null

  // Calculate z-index based on modal stack
  const zIndex = 1000 + (modalStack.current - 1) * 10

  return (
    <div 
      ref={overlayRef}
      className="modal-overlay" 
      onClick={handleOverlayClick}
      style={{ zIndex }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? `modal-title-${title.replace(/\s+/g, '-')}` : undefined}
    >
      <div 
        ref={modalRef}
        className={`modal-content modal-${size}`}
        onClick={(e) => e.stopPropagation()}
        role="document"
      >
        <div className="modal-header">
          {title && (
            <h2 
              id={`modal-title-${title.replace(/\s+/g, '-')}`}
              className="modal-title"
            >
              {title}
            </h2>
          )}
          {showCloseButton && (
            <button 
              ref={closeButtonRef}
              className="modal-close" 
              onClick={onClose} 
              aria-label="Close modal"
              type="button"
            >
              <svg 
                width="16" 
                height="16" 
                viewBox="0 0 16 16" 
                fill="none" 
                stroke="currentColor" 
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M12 4L4 12M4 4l8 8" strokeLinecap="round"/>
              </svg>
            </button>
          )}
        </div>
        <div className="modal-body" onWheel={handleModalContentWheel}>
          {children}
        </div>
        {footer && (
          <div className="modal-footer">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export default Modal

