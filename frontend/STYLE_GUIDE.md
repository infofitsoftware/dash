# Style Guide

## BVS Dashboard - Style Guide

This guide provides practical usage guidelines for implementing designs using the BVS Dashboard design system.

---

## Table of Contents

1. [Getting Started](#getting-started)
2. [Color Usage](#color-usage)
3. [Typography Usage](#typography-usage)
4. [Spacing Guidelines](#spacing-guidelines)
5. [Component Usage](#component-usage)
6. [Layout Patterns](#layout-patterns)
7. [Common Patterns](#common-patterns)
8. [Code Examples](#code-examples)

---

## Getting Started

### Importing Styles

```javascript
// In your component
import './ComponentName.css'
```

### Using Design Tokens

Always use CSS custom properties (design tokens) instead of hardcoded values:

```css
/* ✅ Good */
.my-component {
  color: var(--color-text-primary);
  padding: var(--spacing-4);
  border-radius: var(--radius-md);
}

/* ❌ Bad */
.my-component {
  color: #0f172a;
  padding: 16px;
  border-radius: 10px;
}
```

---

## Color Usage

### Primary Actions

Use the primary accent color for main actions:

```css
.primary-button {
  background: var(--color-accent-primary);
  color: var(--color-text-on-primary);
}

.primary-button:hover {
  background: var(--color-accent-primary-hover);
}
```

### Status Indicators

Use semantic status colors:

```css
.success-badge {
  background: var(--color-success-muted);
  color: var(--color-success-text);
  border: 1px solid var(--color-success);
}

.warning-alert {
  background: var(--color-warning-muted);
  color: var(--color-warning-text);
  border-left: 4px solid var(--color-warning);
}
```

### Text Colors

Use appropriate text colors for hierarchy:

```css
.heading {
  color: var(--color-text-primary);
}

.description {
  color: var(--color-text-secondary);
}

.meta-info {
  color: var(--color-text-muted);
}
```

---

## Typography Usage

### Headings

```css
.page-title {
  font-size: var(--font-size-3xl);
  font-weight: var(--font-weight-bold);
  line-height: var(--line-height-tight);
  color: var(--color-text-primary);
}

.section-heading {
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-snug);
}
```

### Body Text

```css
.body-text {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-normal);
  line-height: var(--line-height-normal);
  color: var(--color-text-primary);
}

.small-text {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}
```

### Labels

```css
.form-label {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  margin-bottom: var(--spacing-2);
}
```

---

## Spacing Guidelines

### Component Spacing

**Card Padding:**
```css
.card {
  padding: var(--spacing-5); /* 24px */
}
```

**Section Spacing:**
```css
.section {
  margin-bottom: var(--spacing-8); /* 64px */
}
```

**Element Gaps:**
```css
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: var(--spacing-4); /* 16px */
}
```

### Spacing Scale Usage

- **Tight Groupings**: `--spacing-1` to `--spacing-2` (4-8px)
- **Component Internal**: `--spacing-3` to `--spacing-4` (12-16px)
- **Component External**: `--spacing-5` to `--spacing-6` (24-32px)
- **Section Separation**: `--spacing-7` to `--spacing-8` (48-64px)

---

## Component Usage

### Buttons

**Primary Button:**
```jsx
<button className="btn btn-primary">
  Save Changes
</button>
```

**Secondary Button:**
```jsx
<button className="btn btn-secondary">
  Cancel
</button>
```

**Button States:**
```css
.btn {
  padding: var(--spacing-3) var(--spacing-5);
  border-radius: var(--radius-md);
  font-weight: var(--font-weight-medium);
  transition: all var(--duration-fast) var(--ease-in-out);
}

.btn:hover {
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.btn:active {
  transform: translateY(0);
}
```

### Cards

```jsx
<div className="card">
  <div className="card-header">
    <h3>Card Title</h3>
  </div>
  <div className="card-body">
    <p>Card content goes here</p>
  </div>
</div>
```

### Forms

```jsx
<div className="form-group">
  <label className="form-label" htmlFor="email">
    Email Address
  </label>
  <input
    type="email"
    id="email"
    className="form-input"
    placeholder="Enter your email"
  />
  <span className="form-error-message">
    Please enter a valid email
  </span>
</div>
```

---

## Layout Patterns

### Page Layout

```jsx
<div className="app">
  <Sidebar />
  <div className="main-content">
    <Header />
    <main className="content-wrapper">
      {/* Page content */}
    </main>
  </div>
  <Footer />
</div>
```

### Grid Layouts

**Metrics Grid:**
```css
.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: var(--spacing-4);
  margin-bottom: var(--spacing-6);
}
```

**Charts Grid:**
```css
.charts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(400px, 1fr));
  gap: var(--spacing-5);
}
```

---

## Common Patterns

### Loading States

```jsx
{loading ? (
  <SkeletonLoader type="card" count={3} />
) : (
  <DataDisplay data={data} />
)}
```

### Empty States

```jsx
{data.length === 0 ? (
  <EmptyState
    icon="📊"
    title="No Data Available"
    message="There is no data to display for the selected filters."
  />
) : (
  <DataTable data={data} />
)}
```

### Error States

```jsx
{error ? (
  <ErrorState
    title="Error Loading Data"
    message={error}
    onRetry={handleRetry}
  />
) : (
  <DataDisplay data={data} />
)}
```

### Filter Indicators

```jsx
<FilterIndicator
  dateRange={dateRange}
  location={location}
  recordCount={data.length}
  onClear={handleClearFilters}
/>
```

---

## Code Examples

### Complete Component Example

```jsx
import React from 'react'
import './MyComponent.css'

function MyComponent({ title, data, loading }) {
  return (
    <div className="my-component">
      <div className="my-component-header">
        <h2 className="my-component-title">{title}</h2>
      </div>
      <div className="my-component-body">
        {loading ? (
          <SkeletonLoader type="card" />
        ) : data.length === 0 ? (
          <EmptyState
            title="No Data"
            message="No data available"
          />
        ) : (
          <div className="my-component-content">
            {/* Render data */}
          </div>
        )}
      </div>
    </div>
  )
}

export default MyComponent
```

```css
/* MyComponent.css */
.my-component {
  background: var(--color-bg-secondary);
  border-radius: var(--radius-lg);
  padding: var(--spacing-5);
  box-shadow: var(--shadow-md);
}

.my-component-header {
  margin-bottom: var(--spacing-4);
  padding-bottom: var(--spacing-3);
  border-bottom: 1px solid var(--color-border-light);
}

.my-component-title {
  font-size: var(--font-size-xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  margin: 0;
}

.my-component-body {
  /* Body styles */
}

.my-component-content {
  display: grid;
  gap: var(--spacing-3);
}
```

---

## Best Practices

### ✅ Do's

1. **Use Design Tokens**: Always use CSS custom properties
2. **Follow Spacing System**: Use the 8px grid system
3. **Maintain Consistency**: Use existing components when possible
4. **Test Responsively**: Test on multiple screen sizes
5. **Accessibility First**: Ensure keyboard navigation and screen reader support
6. **Semantic HTML**: Use appropriate HTML elements
7. **Performance**: Optimize animations and transitions

### ❌ Don'ts

1. **Don't Hardcode Values**: Avoid magic numbers and hardcoded colors
2. **Don't Skip Tokens**: Use design tokens instead of custom values
3. **Don't Ignore Accessibility**: Always include ARIA attributes and keyboard support
4. **Don't Create Duplicates**: Reuse existing components and patterns
5. **Don't Over-animate**: Keep animations subtle and purposeful
6. **Don't Break Layout**: Maintain consistent spacing and alignment

---

## Resources

- [Design System](./DESIGN_SYSTEM.md)
- [Design Tokens](./DESIGN_TOKENS.md)
- [Component Documentation](./COMPONENT_DOCUMENTATION.md)
- [Accessibility Guidelines](./ACCESSIBILITY_GUIDELINES.md)

---

## Version

**Style Guide Version**: 1.0.0  
**Last Updated**: 2024
