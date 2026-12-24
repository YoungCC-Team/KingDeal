import { useLayoutEffect } from 'react'

const revealSelector = '[data-scroll-reveal]'
const staggerStep = 75
const compactAfter = 80
const expandBelow = 56

export function useFloatingCustomerHeader(headerRef) {
  useLayoutEffect(() => {
    const header = headerRef.current
    let frame = 0

    function update() {
      frame = 0
      const compact = header.dataset.compact === 'true'
      const next = window.scrollY > (compact ? expandBelow : compactAfter)
      if (next !== compact) header.dataset.compact = String(next)
    }

    function schedule() {
      if (!frame) frame = window.requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('pageshow', schedule)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('pageshow', schedule)
    }
  }, [headerRef])
}

export function useCustomerNavHover(navRef) {
  useLayoutEffect(() => {
    const nav = navRef.current
    const linkSelector = 'a:not(.shop-nav-session)'
    let target = null

    function hide() {
      target = null
      delete nav.dataset.hoverVisible
    }

    function position() {
      if (!target) return
      if (!nav.contains(target) || !target.getClientRects().length) {
        hide()
        return
      }
      const { left, top, width, height } = target.getBoundingClientRect()
      const bounds = nav.getBoundingClientRect()
      nav.style.setProperty(
        '--nav-hover-x',
        left - bounds.left - nav.clientLeft + nav.scrollLeft + 'px',
      )
      nav.style.setProperty(
        '--nav-hover-y',
        top - bounds.top - nav.clientTop + nav.scrollTop + 'px',
      )
      nav.style.setProperty('--nav-hover-width', width + 'px')
      nav.style.setProperty('--nav-hover-height', height + 'px')
    }

    const observer = window.ResizeObserver ? new ResizeObserver(position) : null

    function hover(event) {
      if (event.pointerType !== 'mouse') return
      if (event.target.closest('.shop-nav-session')) {
        hide()
        return
      }
      const link = event.target.closest(linkSelector)
      if (!link || link === target) return

      const visible =
        target || Number(getComputedStyle(nav, '::before').opacity) > 0
      if (visible) nav.dataset.hoverSliding = 'true'
      else delete nav.dataset.hoverSliding

      if (!target && observer) {
        observer.disconnect()
        observer.observe(nav)
        nav
          .querySelectorAll(linkSelector)
          .forEach((item) => observer.observe(item))
      }

      target = link
      position()
      nav.dataset.hoverVisible = 'true'
    }

    nav.addEventListener('pointerover', hover)
    nav.addEventListener('pointerleave', hide)
    nav.addEventListener('scroll', position, { passive: true })
    window.addEventListener('resize', position)

    return () => {
      observer?.disconnect()
      nav.removeEventListener('pointerover', hover)
      nav.removeEventListener('pointerleave', hide)
      nav.removeEventListener('scroll', position)
      window.removeEventListener('resize', position)
      hide()
      delete nav.dataset.hoverSliding
    }
  }, [navRef])
}

export function useCustomerScrollReveal(rootRef, pathname) {
  useLayoutEffect(() => {
    const root = rootRef.current
    if (!window.IntersectionObserver || !window.MutationObserver) return

    const motionPreference = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    )
    const pending = new Set()
    const playing = new Set()
    const seen = new WeakSet()
    // React can remove and recreate a catalog card when URL filters change.
    const seenProducts = new Set()

    function clearReveal(element) {
      delete element.dataset.scrollRevealState
      element.style.removeProperty('--reveal-delay')
      playing.delete(element)
    }

    function reveal(element, delay) {
      observer.unobserve(element)
      pending.delete(element)
      seen.add(element)
      const key = element.dataset.scrollRevealKey
      if (key) seenProducts.add(key)

      if (delay === undefined || motionPreference?.matches) {
        clearReveal(element)
        return
      }

      playing.add(element)
      element.style.setProperty('--reveal-delay', delay + 'ms')
      element.dataset.scrollRevealState = 'playing'
    }

    const observer = new IntersectionObserver((entries) => {
      const rowsByGrid = new Map()
      for (const { target, isIntersecting, boundingClientRect } of entries) {
        if (!pending.has(target) || !isIntersecting) continue
        const grid = target.parentElement?.closest('[data-scroll-reveal-grid]')
        if (!grid) {
          reveal(target, 0)
          continue
        }

        // Cards in the same CSS grid row share their untransformed top edge.
        const top = Math.round(boundingClientRect.top)
        if (!rowsByGrid.has(grid)) rowsByGrid.set(grid, new Map())
        const rows = rowsByGrid.get(grid)
        if (!rows.has(top)) rows.set(top, [])
        rows.get(top).push({ target, left: boundingClientRect.left })
      }

      for (const rows of rowsByGrid.values()) {
        for (const row of rows.values()) {
          row.sort((a, b) => a.left - b.left)
          row.forEach(({ target }, column) =>
            reveal(target, Math.min(column, 4) * staggerStep),
          )
        }
      }
    })

    function watch(element) {
      if (seen.has(element) || pending.has(element)) return
      if (
        seenProducts.has(element.dataset.scrollRevealKey) ||
        motionPreference?.matches
      ) {
        seen.add(element)
        return
      }

      element.dataset.scrollRevealState = 'pending'
      pending.add(element)
      observer.observe(element)
    }

    function visit(node, callback) {
      if (!(node instanceof Element)) return
      if (node.matches(revealSelector)) callback(node)
      node.querySelectorAll(revealSelector).forEach(callback)
    }

    const changes = new MutationObserver((records) => {
      for (const { addedNodes, removedNodes } of records) {
        for (const node of removedNodes) {
          visit(node, (element) => {
            if (root.contains(element)) return
            observer.unobserve(element)
            pending.delete(element)
            clearReveal(element)
          })
        }
        for (const node of addedNodes) {
          visit(node, (element) => {
            if (root.contains(element)) watch(element)
          })
        }
      }
    })

    function finishAnimation(event) {
      if (
        event.animationName === 'customer-fade-up' &&
        playing.has(event.target)
      )
        clearReveal(event.target)
    }

    function showOnFocus(event) {
      const element = event.target.closest(revealSelector)
      if (pending.has(element) || playing.has(element)) reveal(element)
    }

    function reduceMotion() {
      if (!motionPreference.matches) return
      for (const element of pending) reveal(element)
      for (const element of playing) clearReveal(element)
    }

    visit(root, watch)
    changes.observe(root, { childList: true, subtree: true })
    root.addEventListener('animationend', finishAnimation)
    root.addEventListener('animationcancel', finishAnimation)
    root.addEventListener('focusin', showOnFocus)
    motionPreference?.addEventListener?.('change', reduceMotion)
    return () => {
      observer.disconnect()
      changes.disconnect()
      root.removeEventListener('animationend', finishAnimation)
      root.removeEventListener('animationcancel', finishAnimation)
      root.removeEventListener('focusin', showOnFocus)
      motionPreference?.removeEventListener?.('change', reduceMotion)
      for (const element of pending) clearReveal(element)
      for (const element of playing) clearReveal(element)
    }
  }, [rootRef, pathname])
}
