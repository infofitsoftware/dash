# Accessibility Guidelines

## BVS Dashboard - Accessibility (A11y) Guidelines

This document provides comprehensive accessibility guidelines for the BVS Dashboard, ensuring WCAG AA compliance and optimal user experience for all users.

---

## Table of Contents

1. [Overview](#overview)
2. [WCAG Compliance](#wcag-compliance)
3. [Keyboard Navigation](#keyboard-navigation)
4. [Screen Reader Support](#screen-reader-support)
5. [Color & Contrast](#color--contrast)
6. [Focus Management](#focus-management)
7. [ARIA Usage](#aria-usage)
8. [Form Accessibility](#form-accessibility)
9. [Testing](#testing)
10. [Resources](#resources)

---

## Overview

### Accessibility Goals

- **WCAG AA Compliance**: Meet or exceed WCAG 2.1 Level AA standards
- **Keyboard Accessible**: All functionality available via keyboard
- **Screen Reader Compatible**: Full support for assistive technologies
- **High Contrast**: Sufficient color contrast for readability
- **Clear Focus Indicators**: Visible focus states for all interactive elements

### Target Users

- Users with visual impairments
- Users with motor disabilities
- Users with cognitive disabilities
- Users relying on keyboard navigation
- Users using screen readers
- Users with color vision deficiencies

---

## WCAG Compliance

### Level AA Requirements

**1. Perceivable**
- Text alternatives for images
- Captions for multimedia
- Sufficient color contrast (4.5:1 for normal text, 3:1 for large text)
- Text resizable up to 200% without loss of functionality

**2. Operable**
- Keyboard accessible
- No seizure-inducing content
- Navigable with clear focus order
- Sufficient time limits with controls

**3. Understandable**
- Readable and understandable text
- Predictable functionality
- Input assistance and error identification

**4. Robust**
- Compatible with assistive technologies
- Valid HTML
- Proper use of ARIA attributes

---

## Keyboard Navigation

### Tab Order

- Tab order should follow visual hierarchy
- Logical flow from top to bottom, left to right
- Skip navigation links for main content

### Keyboard Shortcuts

**Global Shortcuts:**
- `Tab`: Move forward through interactive elements
- `Shift + Tab`: Move backward through interactive elements
- `Enter` / `Space`: Activate buttons and links
- `Escape`: Close modals, dropdowns, and overlays
- `Arrow Keys`: Navigate lists, menus, and grids

**Component-Specific:**
- **Sidebar**: Arrow keys navigate menu items
- **Dropdowns**: Arrow keys navigate options, Enter selects
- **Modals**: Tab cycles through focusable elements, Escape closes
- **Tables**: Arrow keys navigate cells

### Implementation Example

```jsx
function Button({ onClick, children }) {
  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onClick()
    }
  }

  return (
    <button
      onClick={onClick}
      onKeyDown={handleKeyDown}
      aria-label={children}
    >
      {children}
    </button>
  )
}
```

---

## Screen Reader Support

### Semantic HTML

Use semantic HTML elements:

```jsx
// ✅ Good
<nav aria-label="Main navigation">
  <ul>
    <li><a href="/dashboard">Dashboard</a></li>
  </ul>
</nav>

// ❌ Bad
<div className="nav">
  <div className="nav-item">Dashboard</div>
</div>
```

### ARIA Labels

Provide descriptive labels:

```jsx
<button
  aria-label="Close modal"
  aria-describedby="modal-description"
>
  ×
</button>
```

### Live Regions

Announce dynamic content changes:

```jsx
<div aria-live="polite" aria-atomic="true" className="sr-only">
  {announcement}
</div>
```

### Skip Navigation

Provide skip links for main content:

```jsx
<SkipNavigation links={[
  { href: '#main-content', label: 'Skip to main content' },
  { href: '#navigation', label: 'Skip to navigation' }
]} />
```

---

## Color & Contrast

### Contrast Requirements

**Text Contrast:**
- Normal text (14px and below): Minimum 4.5:1
- Large text (18px and above): Minimum 3:1
- UI components: Minimum 3:1

**Examples:**
- Primary text on white: `#0f172a` on `#ffffff` = 15.8:1 ✅
- Secondary text on white: `#475569` on `#ffffff` = 6.2:1 ✅
- Primary accent on white: `#4a90a4` on `#ffffff` = 3.2:1 ✅

### Color Independence

Never rely solely on color to convey information:

```jsx
// ✅ Good
<div className="status">
  <span className="status-icon" aria-label="Success">✓</span>
  <span className="status-text">Completed</span>
</div>

// ❌ Bad
<div className="status" style={{ color: 'green' }}>
  Completed
</div>
```

### Focus Indicators

Ensure visible focus indicators:

```css
button:focus-visible {
  outline: 2px solid var(--color-accent-primary);
  outline-offset: 2px;
  border-radius: var(--radius-sm);
}
```

---

## Focus Management

### Focus Trapping

Trap focus within modals and overlays:

```jsx
import { createFocusTrap } from '../utils/a11y'

function Modal({ isOpen, onClose }) {
  const modalRef = useRef(null)

  useEffect(() => {
    if (isOpen && modalRef.current) {
      const trap = createFocusTrap(modalRef.current)
      return () => trap.cleanup()
    }
  }, [isOpen])

  return (
    <div ref={modalRef} role="dialog" aria-modal="true">
      {/* Modal content */}
    </div>
  )
}
```

### Focus Restoration

Restore focus when closing modals:

```jsx
function Modal({ isOpen, onClose, triggerRef }) {
  const { restoreFocus } = createFocusRestore(triggerRef)

  const handleClose = () => {
    restoreFocus()
    onClose()
  }

  // ...
}
```

### Initial Focus

Set initial focus on modal open:

```jsx
useEffect(() => {
  if (isOpen && firstInputRef.current) {
    firstInputRef.current.focus()
  }
}, [isOpen])
```

---

## ARIA Usage

### Roles

Use appropriate ARIA roles:

```jsx
<nav role="navigation" aria-label="Main navigation">
<main role="main" id="main-content">
<aside role="complementary" aria-label="Sidebar">
<dialog role="dialog" aria-modal="true">
<button role="button" aria-pressed={isPressed}>
```

### States

Indicate component states:

```jsx
<button
  aria-expanded={isOpen}
  aria-pressed={isActive}
  aria-disabled={isDisabled}
>
  Toggle
</button>
```

### Labels

Provide accessible names:

```jsx
<button aria-label="Close dialog">
  <CloseIcon aria-hidden="true" />
</button>

<input
  type="search"
  aria-label="Search navigation items"
  aria-describedby="search-help"
/>
```

### Descriptions

Add helpful descriptions:

```jsx
<input
  type="text"
  aria-describedby="email-help"
/>
<span id="email-help" className="sr-only">
  Enter your email address
</span>
```

---

## Form Accessibility

### Labels

Always associate labels with inputs:

```jsx
<div className="form-group">
  <label htmlFor="email" className="form-label">
    Email Address
  </label>
  <input
    type="email"
    id="email"
    className="form-input"
    aria-required="true"
  />
</div>
```

### Error Messages

Associate error messages with inputs:

```jsx
<input
  type="email"
  id="email"
  aria-invalid={hasError}
  aria-describedby="email-error"
/>
{hasError && (
  <span id="email-error" className="form-error-message" role="alert">
    Please enter a valid email address
  </span>
)}
```

### Required Fields

Indicate required fields:

```jsx
<label htmlFor="name">
  Name <span aria-label="required">*</span>
</label>
<input
  type="text"
  id="name"
  aria-required="true"
  required
/>
```

### Fieldsets

Group related form fields:

```jsx
<fieldset>
  <legend>Contact Information</legend>
  <input type="email" />
  <input type="tel" />
</fieldset>
```

---

## Testing

### Automated Testing

Use accessibility testing tools:

- **axe DevTools**: Browser extension for accessibility testing
- **WAVE**: Web accessibility evaluation tool
- **Lighthouse**: Built into Chrome DevTools
- **Pa11y**: Command-line accessibility testing

### Manual Testing

**Keyboard Testing:**
1. Navigate entire application using only keyboard
2. Verify all interactive elements are reachable
3. Check focus indicators are visible
4. Test keyboard shortcuts

**Screen Reader Testing:**
1. Test with NVDA (Windows) or VoiceOver (Mac)
2. Verify all content is announced correctly
3. Check navigation is logical
4. Verify form labels and errors are announced

**Visual Testing:**
1. Test with browser zoom at 200%
2. Test with high contrast mode
3. Test with color blindness simulators
4. Verify text is readable at all sizes

### Checklist

- [ ] All interactive elements keyboard accessible
- [ ] Focus indicators visible on all elements
- [ ] Color contrast meets WCAG AA standards
- [ ] All images have alt text
- [ ] Forms have proper labels and error messages
- [ ] ARIA attributes used correctly
- [ ] Screen reader announces content correctly
- [ ] Skip navigation links present
- [ ] Modal focus trapping works
- [ ] No keyboard traps

---

## Resources

### Documentation

- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [ARIA Authoring Practices](https://www.w3.org/WAI/ARIA/apg/)
- [WebAIM Guidelines](https://webaim.org/articles/)

### Tools

- [axe DevTools](https://www.deque.com/axe/devtools/)
- [WAVE](https://wave.webaim.org/)
- [Color Contrast Checker](https://webaim.org/resources/contrastchecker/)
- [Screen Reader Testing](https://webaim.org/articles/screenreader_testing/)

### Utilities

See `frontend/src/utils/a11y.js` for accessibility utility functions:
- `createAriaId()`: Generate unique ARIA IDs
- `announceToScreenReader()`: Announce messages
- `createFocusTrap()`: Trap focus in modals
- `createFocusRestore()`: Restore focus on close
- `checkColorContrast()`: Verify contrast ratios

---

## Version

**Accessibility Guidelines Version**: 1.0.0  
**Last Updated**: 2024
