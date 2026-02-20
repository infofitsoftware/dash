# Design Tokens

## BVS Dashboard - Design Tokens Reference

This document provides a complete reference for all design tokens used in the BVS Dashboard design system. Design tokens are CSS custom properties (CSS variables) that define the foundational design decisions.

---

## Table of Contents

1. [Color Tokens](#color-tokens)
2. [Typography Tokens](#typography-tokens)
3. [Spacing Tokens](#spacing-tokens)
4. [Border Radius Tokens](#border-radius-tokens)
5. [Shadow Tokens](#shadow-tokens)
6. [Animation Tokens](#animation-tokens)
7. [Layout Tokens](#layout-tokens)
8. [Usage Guidelines](#usage-guidelines)

---

## Color Tokens

### Background Colors

```css
--color-bg-primary: #F1F5F9;        /* Main background */
--color-bg-secondary: #FFFFFF;      /* Card/panel background */
--color-bg-tertiary: #E2E8F0;       /* Subtle background */
--color-bg-elevated: #FFFFFF;       /* Elevated surfaces */
--color-bg-overlay: rgba(15, 23, 42, 0.6); /* Modal overlay */
--color-bg-hover: rgba(241, 245, 249, 0.8); /* Hover state */
--color-bg-active: rgba(226, 232, 240, 0.6); /* Active state */
--color-bg-disabled: #F8FAFC;      /* Disabled state */
```

### Accent Colors

```css
--color-accent-primary: #4a90a4;    /* Main brand color (Healthcare Teal) */
--color-accent-primary-light: #6bb4c9;
--color-accent-primary-dark: #3a7080;
--color-accent-primary-muted: rgba(74, 144, 164, 0.15);
--color-accent-primary-hover: #5ba3b8;
--color-accent-primary-active: #3a7080;

--color-accent-secondary: #5ba3b8;
--color-accent-tertiary: #6bb4c9;
```

### Status Colors

#### Success (Green)
```css
--color-success: #10b981;
--color-success-light: #34d399;
--color-success-dark: #059669;
--color-success-muted: rgba(16, 185, 129, 0.15);
--color-success-text: #065f46;
--color-text-on-success: #FFFFFF;
```

#### Warning (Amber)
```css
--color-warning: #f59e0b;
--color-warning-light: #fbbf24;
--color-warning-dark: #d97706;
--color-warning-muted: rgba(245, 158, 11, 0.15);
--color-warning-text: #92400e;
--color-text-on-warning: #FFFFFF;
```

#### Danger (Red)
```css
--color-danger: #ef4444;
--color-danger-light: #f87171;
--color-danger-dark: #dc2626;
--color-danger-muted: rgba(239, 68, 68, 0.15);
--color-danger-text: #991b1b;
--color-text-on-danger: #FFFFFF;
```

#### Info (Indigo)
```css
--color-info: #6366f1;
--color-info-light: #818cf8;
--color-info-dark: #4f46e5;
--color-info-muted: rgba(99, 102, 241, 0.15);
--color-info-text: #312e81;
--color-text-on-info: #FFFFFF;
```

### Text Colors

```css
--color-text-primary: #0f172a;      /* Main text (WCAG AAA: 15.8:1) */
--color-text-secondary: #475569;     /* Secondary text (WCAG AA: 6.2:1) */
--color-text-muted: #64748b;        /* Muted text (WCAG AA: 4.8:1) */
--color-text-disabled: #94a3b8;     /* Disabled text */
--color-text-accent: #4a90a4;       /* Accent text */
--color-text-inverse: #FFFFFF;      /* Text on dark backgrounds */
--color-text-on-primary: #FFFFFF;   /* Text on primary accent */
```

### Border Colors

```css
--color-border: rgba(148, 163, 184, 0.2); /* Default border */
--color-border-light: rgba(148, 163, 184, 0.1); /* Light border */
--color-border-medium: rgba(148, 163, 184, 0.3); /* Medium border */
--color-border-strong: rgba(148, 163, 184, 0.5); /* Strong border */
--color-border-hover: rgba(74, 144, 164, 0.4); /* Hover border */
--color-border-active: rgba(74, 144, 164, 0.6); /* Active border */
--color-border-focus: rgba(74, 144, 164, 0.8); /* Focus border */
--color-border-error: rgba(239, 68, 68, 0.4); /* Error border */
--color-border-success: rgba(16, 185, 129, 0.4); /* Success border */
```

### Neutral Colors

```css
--color-neutral-50: #F8FAFC;
--color-neutral-100: #F1F5F9;
--color-neutral-200: #E2E8F0;
--color-neutral-300: #CBD5E1;
--color-neutral-400: #94A3B8;
--color-neutral-500: #64748B;
--color-neutral-600: #475569;
--color-neutral-700: #334155;
--color-neutral-800: #1E293B;
--color-neutral-900: #0F172A;
```

### Gradients

```css
--gradient-primary: linear-gradient(135deg, #4a90a4 0%, #5ba3b8 100%);
--gradient-primary-subtle: linear-gradient(135deg, rgba(74, 144, 164, 0.1) 0%, rgba(91, 163, 184, 0.1) 100%);
--gradient-primary-strong: linear-gradient(135deg, #3a7080 0%, #4a90a4 100%);

--gradient-bg-subtle: linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%);
--gradient-bg-card: linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%);
--gradient-bg-overlay: linear-gradient(180deg, rgba(255, 255, 255, 0.95) 0%, rgba(241, 245, 249, 0.95) 100%);

--gradient-success: linear-gradient(135deg, #10b981 0%, #34d399 100%);
--gradient-warning: linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%);
--gradient-danger: linear-gradient(135deg, #ef4444 0%, #f87171 100%);
--gradient-info: linear-gradient(135deg, #6366f1 0%, #818cf8 100%);
```

---

## Typography Tokens

### Font Family

```css
--font-family-primary: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', sans-serif;
--font-family-mono: 'JetBrains Mono', 'Fira Code', 'Consolas', monospace;
```

### Font Sizes

```css
--font-size-xs: 8px;      /* 0.5rem */
--font-size-sm: 10px;     /* 0.625rem */
--font-size-base: 12px;   /* 0.75rem */
--font-size-md: 14px;     /* 0.875rem */
--font-size-lg: 16px;     /* 1rem */
--font-size-xl: 20px;     /* 1.25rem */
--font-size-2xl: 24px;    /* 1.5rem */
--font-size-3xl: 32px;    /* 2rem */
--font-size-4xl: 40px;    /* 2.5rem */
```

### Font Weights

```css
--font-weight-normal: 400;
--font-weight-medium: 500;
--font-weight-semibold: 600;
--font-weight-bold: 700;
```

### Line Heights

```css
--line-height-none: 1;
--line-height-tight: 1.2;
--line-height-snug: 1.375;
--line-height-normal: 1.5;
--line-height-relaxed: 1.625;
--line-height-loose: 2;
```

### Letter Spacing

```css
--letter-spacing-tighter: -0.05em;
--letter-spacing-tight: -0.02em;
--letter-spacing-normal: 0;
--letter-spacing-wide: 0.05em;
--letter-spacing-wider: 0.1em;
--letter-spacing-widest: 0.15em;
```

---

## Spacing Tokens

Based on 8px base unit:

```css
--spacing-0: 0px;
--spacing-1: 4px;    /* 0.25rem */
--spacing-2: 8px;    /* 0.5rem */
--spacing-3: 12px;   /* 0.75rem */
--spacing-4: 16px;   /* 1rem */
--spacing-5: 24px;   /* 1.5rem */
--spacing-6: 32px;   /* 2rem */
--spacing-7: 48px;   /* 3rem */
--spacing-8: 64px;   /* 4rem */
```

---

## Border Radius Tokens

```css
--radius-sm: 6px;
--radius-md: 10px;
--radius-lg: 16px;
--radius-xl: 24px;
--radius-full: 9999px;
```

---

## Shadow Tokens

```css
--shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.08);
--shadow-md: 0 4px 16px rgba(0, 0, 0, 0.1);
--shadow-lg: 0 8px 32px rgba(0, 0, 0, 0.12);
--shadow-xl: 0 12px 48px rgba(0, 0, 0, 0.15);
```

### Glassmorphism

```css
--glass-bg: rgba(255, 255, 255, 0.8);
--glass-bg-hover: rgba(255, 255, 255, 0.95);
--glass-border: rgba(148, 163, 184, 0.2);
--glass-blur: 8px;
```

---

## Animation Tokens

### Durations

```css
--duration-instant: 100ms;
--duration-fast: 150ms;
--duration-normal: 250ms;
--duration-slow: 350ms;
--duration-slower: 500ms;
```

### Easing Functions

```css
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);
--ease-out: cubic-bezier(0, 0, 0.2, 1);
--ease-in: cubic-bezier(0.4, 0, 1, 1);
--ease: cubic-bezier(0.25, 0.1, 0.25, 1);
--bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55);
--smooth: cubic-bezier(0.4, 0, 0.2, 1);
```

### Transitions

```css
--transition-fast: all var(--duration-fast) var(--ease-in-out);
--transition-normal: all var(--duration-normal) var(--ease-in-out);
--transition-slow: all var(--duration-slow) var(--ease-in-out);
--form-transition: all var(--duration-fast) var(--ease-in-out);
```

---

## Layout Tokens

### Container Sizes

```css
--container-sm: 640px;
--container-md: 768px;
--container-lg: 1024px;
--container-xl: 1280px;
--container-2xl: 1536px;
--container-3xl: 1920px;
```

### Z-Index Scale

```css
--z-base: 0;
--z-dropdown: 1000;
--z-sticky: 1020;
--z-fixed: 1030;
--z-modal-backdrop: 1040;
--z-modal: 1050;
--z-popover: 1060;
--z-tooltip: 1070;
```

---

## Usage Guidelines

### ✅ Do's

1. **Always Use Tokens**: Use design tokens instead of hardcoded values
2. **Maintain Consistency**: Use the same tokens for similar purposes
3. **Follow Hierarchy**: Use appropriate tokens for visual hierarchy
4. **Test Contrast**: Ensure color combinations meet WCAG standards

### ❌ Don'ts

1. **Don't Hardcode**: Never use hardcoded colors, sizes, or spacing
2. **Don't Create Custom Values**: Use existing tokens or extend the system
3. **Don't Mix Systems**: Stick to the 8px spacing system
4. **Don't Ignore Accessibility**: Always check contrast ratios

### Examples

```css
/* ✅ Good - Using tokens */
.card {
  background: var(--color-bg-secondary);
  padding: var(--spacing-5);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  color: var(--color-text-primary);
}

/* ❌ Bad - Hardcoded values */
.card {
  background: #FFFFFF;
  padding: 24px;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.1);
  color: #0f172a;
}
```

---

## Resources

- [Design System](./DESIGN_SYSTEM.md)
- [Style Guide](./STYLE_GUIDE.md)
- [Color System Reference](./src/styles/colors.css)

---

## Version

**Design Tokens Version**: 1.0.0  
**Last Updated**: 2024
