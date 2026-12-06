let activeScroller = null

export function registerScroller(scroller) {
  activeScroller = scroller
  return () => {
    if (activeScroller === scroller) activeScroller = null
  }
}

export function scrollToSection(id) {
  const target = document.getElementById(id)
  if (!target) return

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (activeScroller) {
    activeScroller.resize()
    activeScroller.scrollTo(target, { duration: 0.8, immediate: reducedMotion })
  } else {
    target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
  }
}

export function scrollToTop() {
  if (activeScroller) {
    activeScroller.resize()
    activeScroller.scrollTo(0, { immediate: true })
  } else {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }
}
