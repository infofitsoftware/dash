/**
 * Scroll-triggered animations utility
 * Adds fade-in and slide animations when elements come into view
 */

/**
 * Initialize scroll animations for elements with scroll-fade-in or scroll-slide-in classes
 */
export function initScrollAnimations() {
  const observerOptions = {
    threshold: 0.1,
    rootMargin: '0px 0px -50px 0px'
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible')
        // Unobserve after animation to improve performance
        observer.unobserve(entry.target)
      }
    })
  }, observerOptions)

  // Observe all elements with scroll animation classes
  const animatedElements = document.querySelectorAll(
    '.scroll-fade-in, .scroll-slide-in, .scroll-up-fade, .scroll-down-fade'
  )

  animatedElements.forEach(el => {
    observer.observe(el)
  })

  return observer
}

/**
 * Add scroll animation to an element
 * @param {HTMLElement} element - Element to animate
 * @param {string} animationType - Type of animation ('fade', 'slide', 'up', 'down')
 */
export function addScrollAnimation(element, animationType = 'fade') {
  if (!element) return

  const classMap = {
    fade: 'scroll-fade-in',
    slide: 'scroll-slide-in',
    up: 'scroll-up-fade',
    down: 'scroll-down-fade'
  }

  const className = classMap[animationType] || classMap.fade
  element.classList.add(className)

  // Initialize observer if not already done
  if (!window.scrollAnimationObserver) {
    window.scrollAnimationObserver = initScrollAnimations()
  }

  // Observe the new element
  window.scrollAnimationObserver.observe(element)
}

/**
 * Cleanup scroll animations observer
 */
export function cleanupScrollAnimations() {
  if (window.scrollAnimationObserver) {
    window.scrollAnimationObserver.disconnect()
    window.scrollAnimationObserver = null
  }
}
