# Design System Documentation

## BVS Dashboard - Design System

This document provides a comprehensive overview of the BVS Dashboard design system, including design principles, components, patterns, and guidelines.

---

## Table of Contents

1. [Design Principles](#design-principles)
2. [Design Tokens](#design-tokens)
3. [Typography](#typography)
4. [Color System](#color-system)
5. [Spacing System](#spacing-system)
6. [Components](#components)
7. [Layout Patterns](#layout-patterns)
8. [Accessibility](#accessibility)
9. [Responsive Design](#responsive-design)
10. [Animation Guidelines](#animation-guidelines)

---

## Design Principles

### 1. Professional Healthcare Focus
- Clean, clinical aesthetic appropriate for healthcare environments
- Data-driven design that prioritizes clarity and accuracy
- Trustworthy and reliable visual language

### 2. Consistency
- Unified design language across all components
- Predictable patterns and behaviors
- Reusable components and utilities

### 3. Accessibility First
- WCAG AA compliance minimum
- Keyboard navigation support
- Screen reader compatibility
- High contrast ratios

### 4. Performance
- Optimized for fast load times
- Smooth animations and transitions
- Efficient rendering

### 5. Scalability
- Modular component architecture
- Flexible design tokens
- Easy to extend and maintain

---

## Design Tokens

Design tokens are the foundational design decisions that form the basis of our design system. They are defined as CSS custom properties (CSS variables) for easy theming and maintenance.

### Color Tokens

See [DESIGN_TOKENS.md](./DESIGN_TOKENS.md) for complete color token documentation.

**Primary Colors:**
- `--color-accent-primary`: `#4a90a4` (Healthcare Teal)
- `--color-accent-primary-light`: `#6bb4c9`
- `--color-accent-primary-dark`: `#3a7080`

**Status Colors:**
- Success: `--color-success`: `#10b981`
- Warning: `--color-warning`: `#f59e0b`
- Danger: `--color-danger`: `#ef4444`
- Info: `--color-info`: `#6366f1`

### Typography Tokens

**Font Family:**
- Primary: `Inter` (Google Fonts)
- Fallback: `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif`

**Font Sizes:**
- `--font-size-xs`: `8px` (0.5rem)
- `--font-size-sm`: `10px` (0.625rem)
- `--font-size-base`: `12px` (0.75rem)
- `--font-size-md`: `14px` (0.875rem)
- `--font-size-lg`: `16px` (1rem)
- `--font-size-xl`: `20px` (1.25rem)`
- `--font-size-2xl`: `24px` (1.5rem)`
- `--font-size-3xl`: `32px` (2rem)`
- `--font-size-4xl`: `40px` (2.5rem)`

**Font Weights:**
- `--font-weight-normal`: `400`
- `--font-weight-medium`: `500`
- `--font-weight-semibold`: `600`
- `--font-weight-bold`: `700`

### Spacing Tokens

Based on 8px base unit:

- `--spacing-0`: `0px`
- `--spacing-1`: `4px` (0.25rem)
- `--spacing-2`: `8px` (0.5rem)
- `--spacing-3`: `12px` (0.75rem)
- `--spacing-4`: `16px` (1rem)
- `--spacing-5`: `24px` (1.5rem)
- `--spacing-6`: `32px` (2rem)
- `--spacing-7`: `48px` (3rem)
- `--spacing-8`: `64px` (4rem)`

### Border Radius Tokens

- `--radius-sm`: `6px`
- `--radius-md`: `10px`
- `--radius-lg`: `16px`
- `--radius-xl`: `24px`
- `--radius-full`: `9999px`

### Shadow Tokens

- `--shadow-sm`: `0 2px 8px rgba(0, 0, 0, 0.08)`
- `--shadow-md`: `0 4px 16px rgba(0, 0, 0, 0.1)`
- `--shadow-lg`: `0 8px 32px rgba(0, 0, 0, 0.12)`

### Animation Tokens

- `--duration-fast`: `150ms`
- `--duration-normal`: `250ms`
- `--duration-slow`: `350ms`
- `--ease-in-out`: `cubic-bezier(0.4, 0, 0.2, 1)`
- `--ease-out`: `cubic-bezier(0, 0, 0.2, 1)`

---

## Typography

### Font Hierarchy

**Headings:**
- H1: `32px` (2rem), Bold (700), Line Height: 1.2
- H2: `24px` (1.5rem), Semibold (600), Line Height: 1.3
- H3: `20px` (1.25rem), Semibold (600), Line Height: 1.4
- H4: `16px` (1rem), Semibold (600), Line Height: 1.5

**Body Text:**
- Large: `16px` (1rem), Normal (400), Line Height: 1.6
- Base: `14px` (0.875rem), Normal (400), Line Height: 1.5
- Small: `12px` (0.75rem), Normal (400), Line Height: 1.5

**Labels:**
- Form Labels: `14px` (0.875rem), Medium (500)
- Small Labels: `12px` (0.75rem), Medium (500)

### Usage Guidelines

- Use headings to establish visual hierarchy
- Maintain consistent line heights for readability
- Use appropriate font weights to convey importance
- Ensure sufficient contrast (WCAG AA minimum)

---

## Color System

### Color Usage

**Primary Accent (`#4a90a4`):**
- Primary actions (buttons, links)
- Active states
- Brand elements (logo, icons)
- Focus indicators

**Status Colors:**
- Success: Completed actions, positive metrics
- Warning: Cautionary information, pending states
- Danger: Errors, critical alerts
- Info: Informational messages, neutral states

**Text Colors:**
- Primary: Main content text
- Secondary: Supporting text, descriptions
- Muted: Less important information
- Disabled: Inactive elements

### Contrast Requirements

All color combinations must meet WCAG AA standards:
- Normal text: Minimum 4.5:1 contrast ratio
- Large text (18px+): Minimum 3:1 contrast ratio
- UI components: Minimum 3:1 contrast ratio

---

## Spacing System

### 8px Grid System

All spacing follows an 8px base unit for consistency and visual rhythm.

**Usage:**
- Use spacing tokens for margins and padding
- Maintain consistent spacing between related elements
- Use larger spacing for section separation
- Use smaller spacing for tight groupings

**Examples:**
```css
/* Card padding */
padding: var(--spacing-5); /* 24px */

/* Section margin */
margin-bottom: var(--spacing-8); /* 64px */

/* Element gap */
gap: var(--spacing-4); /* 16px */
```

---

## Components

### Component Categories

1. **Layout Components**
   - Sidebar
   - Header
   - Footer
   - Content Wrapper

2. **Data Display**
   - MetricCard
   - DataTable
   - Charts (various types)
   - ProgressBar

3. **Navigation**
   - Breadcrumbs
   - SkipNavigation
   - FilterBar
   - FilterDropdown

4. **Forms & Inputs**
   - DateRangePicker
   - FilterDropdown
   - Form inputs (via forms.css)

5. **Feedback**
   - LoadingSpinner
   - SkeletonLoader
   - EmptyState
   - ErrorState
   - Modal

6. **Overlays**
   - Modal
   - Tooltips (via CSS)

### Component Documentation

See [COMPONENT_DOCUMENTATION.md](./COMPONENT_DOCUMENTATION.md) for detailed component prop documentation.

---

## Layout Patterns

### Main Layout Structure

```
┌─────────────────────────────────────┐
│           Header                     │
├──────────┬──────────────────────────┤
│          │                          │
│ Sidebar  │    Main Content          │
│          │                          │
│          │                          │
└──────────┴──────────────────────────┘
│           Footer                     │
└─────────────────────────────────────┘
```

### Content Grid Patterns

**Metrics Grid:**
- Responsive grid: 1 column (mobile) → 2 columns (tablet) → 3-5 columns (desktop)
- Equal card heights
- Consistent spacing

**Charts Grid:**
- 1-2 columns based on chart size
- Responsive breakpoints
- Maintain aspect ratios

---

## Accessibility

### WCAG Compliance

- **Level AA** minimum compliance
- All interactive elements keyboard accessible
- Screen reader compatible
- High contrast ratios
- Focus indicators visible

### Keyboard Navigation

- Tab order follows visual hierarchy
- Escape key closes modals/dropdowns
- Arrow keys navigate lists/menus
- Enter/Space activate buttons

### Screen Reader Support

- Semantic HTML elements
- ARIA labels and roles
- Live regions for dynamic content
- Skip navigation links

See [ACCESSIBILITY_GUIDELINES.md](./ACCESSIBILITY_GUIDELINES.md) for complete guidelines.

---

## Responsive Design

### Breakpoints

- **Mobile**: `< 768px`
- **Tablet**: `768px - 1024px`
- **Desktop**: `> 1024px`
- **Large Desktop**: `> 1440px`

### Mobile-First Approach

- Design for mobile first
- Progressive enhancement for larger screens
- Touch-friendly targets (minimum 44x44px)
- Optimized layouts for small screens

See [RESPONSIVE_DESIGN.md](./RESPONSIVE_DESIGN.md) for complete guidelines.

---

## Animation Guidelines

### Animation Principles

1. **Purposeful**: Animations should enhance UX, not distract
2. **Fast**: Keep animations short (150-350ms)
3. **Smooth**: Use appropriate easing functions
4. **Accessible**: Respect `prefers-reduced-motion`

### Common Animations

- **Fade In/Out**: Content appearance/disappearance
- **Slide**: Drawers, modals, dropdowns
- **Scale**: Button presses, card hovers
- **Shimmer**: Loading states

See [ANIMATION_GUIDELINES.md](./ANIMATION_GUIDELINES.md) for complete guidelines and examples.

---

## Usage Guidelines

### Do's ✅

- Use design tokens for all styling
- Follow the 8px spacing system
- Maintain consistent component usage
- Test for accessibility
- Use semantic HTML
- Follow responsive design patterns

### Don'ts ❌

- Don't use hardcoded colors
- Don't create custom spacing values
- Don't skip accessibility features
- Don't use non-semantic HTML
- Don't ignore responsive breakpoints
- Don't add unnecessary animations

---

## Resources

- [Style Guide](./STYLE_GUIDE.md)
- [Design Tokens](./DESIGN_TOKENS.md)
- [Component Documentation](./COMPONENT_DOCUMENTATION.md)
- [Accessibility Guidelines](./ACCESSIBILITY_GUIDELINES.md)
- [Animation Guidelines](./ANIMATION_GUIDELINES.md)
- [Responsive Design](./RESPONSIVE_DESIGN.md)
- [Brand Guidelines](./src/docs/BRAND_GUIDELINES.md)

---

## Version

**Design System Version**: 1.0.0  
**Last Updated**: 2024
