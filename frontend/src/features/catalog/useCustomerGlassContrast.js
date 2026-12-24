import { useLayoutEffect } from 'react'

export function useCustomerGlassContrast(headerRef, mainRef, overHero) {
  useLayoutEffect(() => {
    if (!overHero) return

    const header = headerRef.current
    const surfaces = mainRef.current.querySelectorAll('[data-dark-surface]')
    const panel = header.firstElementChild
    let observer
    let frame

    function updateTone() {
      frame = undefined
      const { top, height } = panel.getBoundingClientRect()
      const center = Math.floor(top + height / 2)
      const dark = Array.from(surfaces).some((surface) => {
        const bounds = surface.getBoundingClientRect()
        return bounds.top <= center && bounds.bottom > center
      })
      const tone = dark ? 'dark' : 'light'
      if (header.dataset.glassTone !== tone) header.dataset.glassTone = tone
    }

    function scheduleTone() {
      if (frame === undefined) frame = window.requestAnimationFrame(updateTone)
    }

    function observeSurfaces() {
      observer?.disconnect()
      updateTone()
      if (!window.IntersectionObserver) return

      const { top, height } = panel.getBoundingClientRect()
      const center = Math.floor(top + height / 2)
      const bottom = Math.max(0, window.innerHeight - center - 1)
      // Observe a horizontal strip at the center of the glass.
      observer = new IntersectionObserver(updateTone, {
        rootMargin: '-' + center + 'px 0px -' + bottom + 'px 0px',
      })
      surfaces.forEach((surface) => observer.observe(surface))
    }

    observeSurfaces()
    window.addEventListener('resize', observeSurfaces)
    if (!window.IntersectionObserver)
      window.addEventListener('scroll', scheduleTone, { passive: true })

    return () => {
      observer?.disconnect()
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', observeSurfaces)
      window.removeEventListener('scroll', scheduleTone)
      delete header.dataset.glassTone
    }
  }, [headerRef, mainRef, overHero])
}
