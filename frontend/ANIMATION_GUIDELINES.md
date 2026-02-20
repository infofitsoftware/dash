# Animation Guidelines

## BVS Dashboard - Animation & Micro-interaction Guidelines

This document provides comprehensive guidelines for implementing animations and micro-interactions in the BVS Dashboard, ensuring smooth, purposeful, and accessible animations.

---

## Table of Contents

1. [Animation Principles](#animation-principles)
2. [Animation Tokens](#animation-tokens)
3. [Common Animations](#common-animations)
4. [Micro-interactions](#micro-interactions)
5. [Accessibility](#accessibility)
6. [Performance](#performance)
7. [Code Examples](#code-examples)

---

## Animation Principles

### 1. Purposeful
Animations should enhance user experience and provide feedback, not distract.

### 2. Fast
Keep animations short and snappy:
- **Fast**: 150ms for immediate feedback
- **Normal**: 250ms for standard transitions
- **Slow**: 350ms for complex animations

### 3. Smooth
Use appropriate easing functions for natural motion:
- **Ease Out**: For entrances (elements appearing)
- **Ease In**: For exits (elements disappearing)
- **Ease In Out**: For state changes

### 4. Accessible
Respect user preferences:
- Honor `prefers-reduced-motion`
- Provide alternative feedback for users who disable animations
- Ensure animations don't cause motion sickness

---

## Animation Tokens

### Durations

```css
--duration-instant: 100ms;  /* Instant feedback */
--duration-fast: 150ms;     /* Quick transitions */
--duration-normal: 250ms;   /* Standard transitions */
--duration-slow: 350ms;     /* Complex animations */
--duration-slower: 500ms;   /* Extended animations */
```

### Easing Functions

```css
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);  /* Standard */
--ease-out: cubic-bezier(0, 0, 0.2, 1);        /* Entrances */
--ease-in: cubic-bezier(0.4, 0, 1, 1);         /* Exits */
--bounce: cubic-bezier(0.68, -0.55, 0.265, 1.55); /* Playful */
```

### Transitions

```css
--transition-fast: all var(--duration-fast) var(--ease-in-out);
--transition-normal: all var(--duration-normal) var(--ease-in-out);
--transition-slow: all var(--duration-slow) var(--ease-in-out);
```

---

## Common Animations

### Fade In/Out

**Use Case**: Content appearance/disappearance

```css
@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes fadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}

.element {
  animation: fadeIn var(--duration-normal) var(--ease-out);
}
```

### Slide In

**Use Case**: Modals, dropdowns, drawers

```css
@keyframes slideInFromTop {
  from {
    opacity: 0;
    transform: translateY(-20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.modal {
  animation: slideInFromTop var(--duration-normal) var(--ease-out);
}
```

### Scale

**Use Case**: Button presses, card hovers

```css
@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

.button:active {
  transform: scale(0.98);
  transition: transform var(--duration-fast) var(--ease-out);
}
```

### Shimmer

**Use Case**: Loading states

```css
@keyframes shimmer {
  0% {
    background-position: -1000px 0;
  }
  100% {
    background-position: 1000px 0;
  }
}

.skeleton {
  background: linear-gradient(
    90deg,
    var(--color-bg-tertiary) 0%,
    var(--color-bg-hover) 50%,
    var(--color-bg-tertiary) 100%
  );
  background-size: 1000px 100%;
  animation: shimmer 2s infinite;
}
```

---

## Micro-interactions

### Button Hover

```css
.button {
  transition: all var(--duration-fast) var(--ease-in-out);
}

.button:hover {
  transform: translateY(-1px);
  box-shadow: var(--shadow-md);
}

.button:active {
  transform: translateY(0);
  box-shadow: var(--shadow-sm);
}
```

### Card Hover

```css
.card {
  transition: transform var(--duration-normal) var(--ease-out),
              box-shadow var(--duration-normal) var(--ease-out);
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
}
```

### Input Focus

```css
.input {
  transition: border-color var(--duration-fast) var(--ease-in-out),
              box-shadow var(--duration-fast) var(--ease-in-out);
}

.input:focus {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 3px var(--color-accent-primary-muted);
}
```

### Loading Spinner

```css
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

.spinner {
  animation: spin 1s linear infinite;
}
```

### Pulse

```css
@keyframes pulse {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

.pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
```

---

## Accessibility

### Respect Reduced Motion

Always check for `prefers-reduced-motion`:

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
```

### JavaScript Implementation

```javascript
import { prefersReducedMotion } from '../utils/performance'

function AnimatedComponent() {
  const shouldAnimate = !prefersReducedMotion()
  
  return (
    <div
      className={shouldAnimate ? 'animated' : 'static'}
      style={{
        transition: shouldAnimate 
          ? 'all var(--duration-normal) var(--ease-in-out)'
          : 'none'
      }}
    >
      Content
    </div>
  )
}
```

### Focus Indicators

Ensure focus indicators are animated but always visible:

```css
.button:focus-visible {
  outline: 2px solid var(--color-accent-primary);
  outline-offset: 2px;
  transition: outline-offset var(--duration-fast) var(--ease-out);
}
```

---

## Performance

### Use Transform and Opacity

For best performance, animate `transform` and `opacity`:

```css
/* ✅ Good - GPU accelerated */
.element {
  transform: translateY(0);
  opacity: 1;
  transition: transform var(--duration-normal), opacity var(--duration-normal);
}

.element.animate {
  transform: translateY(-10px);
  opacity: 0.8;
}

/* ❌ Bad - Causes layout reflow */
.element {
  top: 0;
  transition: top var(--duration-normal);
}

.element.animate {
  top: -10px;
}
```

### Will-Change

Use `will-change` sparingly for elements that will animate:

```css
.animated-element {
  will-change: transform, opacity;
}

/* Remove after animation */
.animated-element.animation-complete {
  will-change: auto;
}
```

### Debounce Animations

For scroll-based animations, debounce the scroll handler:

```javascript
import { debounce } from '../utils/performance'

const handleScroll = debounce(() => {
  // Animation logic
}, 16) // ~60fps
```

---

## Code Examples

### Modal Animation

```css
.modal-backdrop {
  animation: fadeIn var(--duration-normal) var(--ease-out);
}

.modal-content {
  animation: scaleIn var(--duration-normal) var(--ease-out);
}

@keyframes scaleIn {
  from {
    opacity: 0;
    transform: scale(0.95) translateY(-10px);
  }
  to {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}
```

### Dropdown Animation

```css
.dropdown {
  animation: slideDown var(--duration-fast) var(--ease-out);
}

@keyframes slideDown {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

### Skeleton Loading

```css
.skeleton {
  background: var(--color-bg-tertiary);
  border-radius: var(--radius-md);
  position: relative;
  overflow: hidden;
}

.skeleton::after {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: linear-gradient(
    90deg,
    transparent,
    rgba(255, 255, 255, 0.4),
    transparent
  );
  animation: shimmer 1.5s infinite;
}

@keyframes shimmer {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(100%);
  }
}
```

### Stagger Animation

```css
.list-item {
  animation: fadeInUp var(--duration-normal) var(--ease-out) both;
}

.list-item:nth-child(1) { animation-delay: 0ms; }
.list-item:nth-child(2) { animation-delay: 50ms; }
.list-item:nth-child(3) { animation-delay: 100ms; }
.list-item:nth-child(4) { animation-delay: 150ms; }

@keyframes fadeInUp {
  from {
    opacity: 0;
    transform: translateY(20px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
```

---

## Best Practices

### ✅ Do's

1. **Keep it Fast**: Use 150-250ms for most animations
2. **Use Easing**: Apply appropriate easing functions
3. **Respect Preferences**: Honor `prefers-reduced-motion`
4. **Optimize Performance**: Animate `transform` and `opacity`
5. **Provide Feedback**: Use animations to show state changes
6. **Test Thoroughly**: Test on various devices and browsers

### ❌ Don'ts

1. **Don't Over-animate**: Avoid excessive or distracting animations
2. **Don't Ignore Accessibility**: Always respect reduced motion
3. **Don't Animate Layout**: Avoid animating properties that cause reflow
4. **Don't Use Long Durations**: Keep animations under 500ms
5. **Don't Skip Testing**: Test animations on real devices

---

## Resources

- [Design System](./DESIGN_SYSTEM.md)
- [Design Tokens](./DESIGN_TOKENS.md)
- [Animation Utilities](./src/styles/animations.css)

---

## Version

**Animation Guidelines Version**: 1.0.0  
**Last Updated**: 2024
