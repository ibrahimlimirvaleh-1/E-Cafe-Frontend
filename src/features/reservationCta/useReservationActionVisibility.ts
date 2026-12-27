import { useEffect, useState, type RefObject } from 'react'

export function useReservationActionVisibility(anchor: RefObject<HTMLAnchorElement | null>, floating: RefObject<HTMLAnchorElement | null>) {
  const [pinned, setPinned] = useState(false)
  useEffect(() => {
    const node = anchor.current
    if (!node) return
    const header = document.querySelector('.site-topbar')
    let disposed = false, frame = 0, generation = 0
    let observer: IntersectionObserver | undefined
    const update = (above: boolean) => {
      if (disposed) return
      if (!above && document.activeElement === floating.current) node.focus({ preventScroll: true })
      setPinned(above)
    }
    const headerBottom = () => Math.max(0, header?.getBoundingClientRect().bottom ?? 0)
    const measure = () => { frame = 0; update(node.getBoundingClientRect().top < headerBottom()) }
    const schedule = () => { if (!frame && !disposed) frame = requestAnimationFrame(measure) }
    const observe = () => {
      if (disposed) return
      observer?.disconnect()
      const epoch = ++generation
      if (typeof IntersectionObserver === 'undefined') { schedule(); return }
      const top = headerBottom()
      observer = new IntersectionObserver(entries => {
        if (disposed || epoch !== generation) return
        const entry = entries.find(value => value.target === node)
        if (entry) update(entry.boundingClientRect.top < top)
      }, { rootMargin: `-${top}px 0px 0px 0px`, threshold: [0, 1] })
      observer.observe(node)
    }
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(observe)
    if (header) resize?.observe(header)
    window.addEventListener('resize', observe)
    if (typeof IntersectionObserver === 'undefined') window.addEventListener('scroll', schedule, { passive: true })
    observe()
    return () => {
      disposed = true; observer?.disconnect(); resize?.disconnect(); cancelAnimationFrame(frame)
      window.removeEventListener('resize', observe); window.removeEventListener('scroll', schedule)
    }
  }, [anchor, floating])
  return pinned
}
