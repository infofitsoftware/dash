# Responsive Design Guidelines

## BVS Dashboard - Responsive Design Guidelines

This document provides comprehensive guidelines for implementing responsive design in the BVS Dashboard, ensuring optimal user experience across all device sizes.

---

## Table of Contents

1. [Breakpoints](#breakpoints)
2. [Mobile-First Approach](#mobile-first-approach)
3. [Layout Patterns](#layout-patterns)
4. [Component Adaptations](#component-adaptations)
5. [Typography Scaling](#typography-scaling)
6. [Touch Targets](#touch-targets)
7. [Navigation Patterns](#navigation-patterns)
8. [Code Examples](#code-examples)

---

## Breakpoints

### Standard Breakpoints

```css
/* Mobile */
@media (max-width: 767px) { /* < 768px */ }

/* Tablet */
@media (min-width: 768px) and (max-width: 1023px) { /* 768px - 1024px */ }

/* Desktop */
@media (min-width: 1024px) { /* > 1024px */ }

/* Large Desktop */
@media (min-width: 1440px) { /* > 1440px */ }
```

### Custom Breakpoints

```css
:root {
  --breakpoint-sm: 640px;
  --breakpoint-md: 768px;
  --breakpoint-lg: 1024px;
  --breakpoint-xl: 1280px;
  --breakpoint-2xl: 1536px;
}
```

---

## Mobile-First Approach

### Philosophy

Design and develop for mobile devices first, then progressively enhance for larger screens.

### Benefits

- Better performance on mobile
- Forces focus on essential content
- Easier to scale up than scale down
- Better user experience on all devices

### Implementation

```css
/* Mobile-first: Base styles for mobile */
.container {
  padding: var(--spacing-4);
  width: 100%;
}

/* Tablet and up */
@media (min-width: 768px) {
  .container {
    padding: var(--spacing-6);
    max-width: var(--container-md);
  }
}

/* Desktop and up */
@media (min-width: 1024px) {
  .container {
    padding: var(--spacing-8);
    max-width: var(--container-lg);
  }
}
```

---

## Layout Patterns

### Sidebar Layout

**Mobile**: Hidden, accessible via drawer
**Tablet**: Collapsible sidebar
**Desktop**: Always visible sidebar

```css
.sidebar {
  position: fixed;
  left: 0;
  top: 0;
  height: 100vh;
  width: var(--sidebar-width);
  transform: translateX(-100%);
  transition: transform var(--duration-normal) var(--ease-in-out);
}

.sidebar.open {
  transform: translateX(0);
}

@media (min-width: 1024px) {
  .sidebar {
    position: relative;
    transform: translateX(0);
  }
}
```

### Grid Layouts

**Metrics Grid:**
```css
.metrics-grid {
  display: grid;
  grid-template-columns: 1fr; /* Mobile: 1 column */
  gap: var(--spacing-4);
}

@media (min-width: 768px) {
  .metrics-grid {
    grid-template-columns: repeat(2, 1fr); /* Tablet: 2 columns */
  }
}

@media (min-width: 1024px) {
  .metrics-grid {
    grid-template-columns: repeat(3, 1fr); /* Desktop: 3 columns */
  }
}

@media (min-width: 1440px) {
  .metrics-grid {
    grid-template-columns: repeat(5, 1fr); /* Large: 5 columns */
  }
}
```

**Charts Grid:**
```css
.charts-grid {
  display: grid;
  grid-template-columns: 1fr; /* Mobile: 1 column */
  gap: var(--spacing-4);
}

@media (min-width: 768px) {
  .charts-grid {
    grid-template-columns: repeat(2, 1fr); /* Tablet: 2 columns */
  }
}
```

---

## Component Adaptations

### Cards

**Mobile**: Full width, stacked
**Tablet**: 2 columns
**Desktop**: 3-5 columns

```css
.card {
  width: 100%;
  margin-bottom: var(--spacing-4);
}

@media (min-width: 768px) {
  .card {
    width: calc(50% - var(--spacing-2));
    display: inline-block;
  }
}

@media (min-width: 1024px) {
  .card {
    width: calc(33.333% - var(--spacing-3));
  }
}
```

### Tables

**Mobile**: Horizontal scroll or card view
**Desktop**: Full table view

```css
.table-container {
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
}

@media (min-width: 1024px) {
  .table-container {
    overflow-x: visible;
  }
}
```

### Modals

**Mobile**: Full screen or bottom sheet
**Desktop**: Centered modal

```css
.modal-content {
  width: 100%;
  height: 100%;
  border-radius: 0;
}

@media (min-width: 768px) {
  .modal-content {
    width: 90%;
    max-width: 600px;
    height: auto;
    border-radius: var(--radius-lg);
  }
}
```

---

## Typography Scaling

### Responsive Typography

```css
.heading {
  font-size: var(--font-size-2xl); /* Mobile: 24px */
}

@media (min-width: 768px) {
  .heading {
    font-size: var(--font-size-3xl); /* Tablet: 32px */
  }
}

@media (min-width: 1024px) {
  .heading {
    font-size: var(--font-size-4xl); /* Desktop: 40px */
  }
}
```

### Fluid Typography

```css
.heading {
  font-size: clamp(24px, 4vw, 40px);
}
```

---

## Touch Targets

### Minimum Sizes

- **Minimum Touch Target**: 44x44px (iOS) / 48x48px (Android)
- **Recommended Touch Target**: 48x48px
- **Spacing Between Targets**: Minimum 8px

### Implementation

```css
.button {
  min-height: 44px;
  min-width: 44px;
  padding: var(--spacing-3) var(--spacing-4);
}

@media (min-width: 1024px) {
  .button {
    min-height: 36px;
    padding: var(--spacing-2) var(--spacing-3);
  }
}
```

---

## Navigation Patterns

### Mobile Navigation

**Drawer Pattern:**
- Hidden by default
- Opens from left/right
- Overlay backdrop
- Close on outside click

```jsx
function MobileNavigation() {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <>
      <button
        className="mobile-menu-toggle"
        onClick={() => setIsOpen(true)}
        aria-label="Open navigation"
      >
        Menu
      </button>
      
      <nav
        className={`sidebar ${isOpen ? 'open' : ''}`}
        aria-hidden={!isOpen}
      >
        {/* Navigation content */}
      </nav>
      
      {isOpen && (
        <div
          className="overlay"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}
    </>
  )
}
```

### Desktop Navigation

- Always visible sidebar
- Collapsible option
- Breadcrumb navigation
- Filter bar in header

---

## Code Examples

### Responsive Container

```css
.container {
  width: 100%;
  padding: var(--spacing-4);
  margin: 0 auto;
}

@media (min-width: 640px) {
  .container {
    max-width: var(--container-sm);
  }
}

@media (min-width: 768px) {
  .container {
    max-width: var(--container-md);
    padding: var(--spacing-6);
  }
}

@media (min-width: 1024px) {
  .container {
    max-width: var(--container-lg);
    padding: var(--spacing-8);
  }
}
```

### Responsive Grid

```css
.grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--spacing-4);
}

@media (min-width: 640px) {
  .grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (min-width: 1024px) {
  .grid {
    grid-template-columns: repeat(3, 1fr);
    gap: var(--spacing-6);
  }
}
```

### Responsive Images

```css
.responsive-image {
  width: 100%;
  height: auto;
  object-fit: cover;
}

@media (min-width: 1024px) {
  .responsive-image {
    max-width: 800px;
  }
}
```

### Hide/Show Elements

```css
.mobile-only {
  display: block;
}

.desktop-only {
  display: none;
}

@media (min-width: 1024px) {
  .mobile-only {
    display: none;
  }
  
  .desktop-only {
    display: block;
  }
}
```

---

## Best Practices

### ✅ Do's

1. **Mobile-First**: Design for mobile, enhance for desktop
2. **Test on Real Devices**: Test on actual devices, not just emulators
3. **Touch-Friendly**: Ensure adequate touch target sizes
4. **Performance**: Optimize images and assets for mobile
5. **Progressive Enhancement**: Add features for larger screens
6. **Flexible Layouts**: Use flexible units (%, fr, auto)
7. **Readable Text**: Ensure text is readable at all sizes

### ❌ Don'ts

1. **Don't Hide Important Content**: Don't hide critical content on mobile
2. **Don't Use Fixed Widths**: Avoid fixed pixel widths
3. **Don't Ignore Touch**: Ensure all interactions work on touch devices
4. **Don't Skip Testing**: Test on multiple devices and browsers
5. **Don't Overcomplicate**: Keep layouts simple and maintainable
6. **Don't Break Layouts**: Ensure layouts don't break at breakpoints

---

## Testing

### Device Testing

Test on:
- **Mobile**: iPhone (various sizes), Android phones
- **Tablet**: iPad, Android tablets
- **Desktop**: Various screen sizes (1024px - 2560px)

### Browser Testing

Test on:
- Chrome (mobile & desktop)
- Safari (iOS & macOS)
- Firefox
- Edge

### Tools

- Chrome DevTools Device Mode
- BrowserStack
- Responsive Design Mode
- Real device testing

---

## Resources

- [Design System](./DESIGN_SYSTEM.md)
- [Style Guide](./STYLE_GUIDE.md)
- [Responsive Utilities](./src/styles/responsive.css)

---

## Version

**Responsive Design Guidelines Version**: 1.0.0  
**Last Updated**: 2024
