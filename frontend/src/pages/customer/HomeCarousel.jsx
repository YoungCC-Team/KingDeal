import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Children, useEffect, useId, useRef, useState } from 'react'

const edgeTolerance = 2

export function HomeCarousel({
  title,
  description,
  controlLabel,
  kind,
  action,
  children,
}) {
  const id = useId()
  const track = useRef(null)
  const slideCount = Children.count(children)
  const [edges, setEdges] = useState({ start: true, end: true })

  function updateEdges(element) {
    const start = element.scrollLeft <= edgeTolerance
    const end =
      element.scrollLeft >=
      element.scrollWidth - element.clientWidth - edgeTolerance
    setEdges((current) =>
      current.start === start && current.end === end ? current : { start, end },
    )
  }

  useEffect(() => {
    if (!track.current) return
    const element = track.current
    const measure = () => updateEdges(element)
    measure()

    const observer = window.ResizeObserver && new ResizeObserver(measure)
    observer?.observe(element)
    if (!observer) window.addEventListener('resize', measure)
    return () => {
      observer?.disconnect()
      if (!observer) window.removeEventListener('resize', measure)
    }
  }, [slideCount])

  function goBySlide(direction) {
    const element = track.current
    const limit = element.scrollWidth - element.clientWidth
    const first = element.firstElementChild.offsetLeft
    const positions = Array.from(element.children, (slide) =>
      Math.min(slide.offsetLeft - first, limit),
    )
    const left = element.scrollLeft
    const next =
      direction > 0
        ? positions.find((position) => position > left + edgeTolerance)
        : positions.findLast((position) => position < left - edgeTolerance)
    if (next !== undefined) element.scrollTo({ left: next })
  }

  function handleKeyDown(event) {
    if (event.target !== event.currentTarget) return
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowRight':
        event.preventDefault()
        goBySlide(event.key === 'ArrowRight' ? 1 : -1)
        break
      case 'Home':
      case 'End':
        event.preventDefault()
        event.currentTarget.scrollTo({
          left: event.key === 'Home' ? 0 : event.currentTarget.scrollWidth,
        })
        break
    }
  }

  return (
    <section
      className="home-width home-showcase"
      aria-labelledby={id + '-title'}
      data-showcase={kind}
    >
      <div className="home-showcase-heading" data-scroll-reveal>
        <div>
          <h2 id={id + '-title'}>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        <div className="home-showcase-actions">
          {action}
          {slideCount > 0 && (
            <div className="home-rail-buttons">
              <button
                type="button"
                aria-label={controlLabel + ' sebelumnya'}
                aria-controls={id}
                aria-disabled={edges.start}
                onClick={() => goBySlide(-1)}
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={controlLabel + ' berikutnya'}
                aria-controls={id}
                aria-disabled={edges.end}
                onClick={() => goBySlide(1)}
              >
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
      {slideCount > 0 && (
        <ul
          id={id}
          ref={track}
          className="home-rail"
          role="list"
          aria-label={'Daftar ' + controlLabel.toLocaleLowerCase('id-ID')}
          data-scroll-reveal-grid
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onScroll={(event) => updateEdges(event.currentTarget)}
        >
          {children}
        </ul>
      )}
    </section>
  )
}
