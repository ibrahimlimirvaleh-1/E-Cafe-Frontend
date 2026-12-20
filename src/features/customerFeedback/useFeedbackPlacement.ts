import { useEffect, useState } from 'react'
import type { FeedbackPlacement } from './types/FeedbackPlacement'

const obstacles = '[data-feedback-bottom-surface],.announcement-panel,.session-termination-notice,.staff-action-toast,.notification-popover,.user-profile-menu'

export function useFeedbackPlacement(route: string): FeedbackPlacement {
  const [placement, setPlacement] = useState<FeedbackPlacement>({ bottom: 0, hidden: false })
  useEffect(() => {
    let frame = 0, disposed = false
    const observed = new Set<Element>()
    const resize = new ResizeObserver(() => schedule())
    const measure = () => {
      frame = 0
      if (disposed) return
      const viewport = window.visualViewport
      const height = viewport?.height ?? window.innerHeight, top = viewport?.offsetTop ?? 0
      const mobile = window.innerWidth <= 600, right = mobile ? 16 : 24
      const left = window.innerWidth - right - 56
      let bottom = window.innerHeight - (top + height)
      let hidden = Boolean(document.querySelector('dialog[open]:not(.feedback-dialog),.modal-backdrop'))
      const present = new Set<Element>()
      for (const element of document.querySelectorAll<HTMLElement>(obstacles)) {
        present.add(element)
        if (!observed.has(element)) { observed.add(element); resize.observe(element) }
        const rect = element.getBoundingClientRect(), style = getComputedStyle(element)
        if (!rect.width || !rect.height || style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue
        if (rect.right <= left || rect.left >= left + 56 || rect.top >= top + height || rect.bottom <= top) continue
        if (style.position !== 'fixed' && style.position !== 'sticky') continue
        bottom = Math.max(bottom, window.innerHeight - rect.top + 12 - (mobile ? 20 : 24))
      }
      for (const element of observed) if (!present.has(element)) { resize.unobserve(element); observed.delete(element) }
      const headerBottom = document.querySelector('.site-topbar')?.getBoundingClientRect().bottom ?? top
      hidden ||= window.innerHeight - bottom - (mobile ? 20 : 24) - 56 < Math.max(top, headerBottom) + 12
      setPlacement(previous => previous.bottom === bottom && previous.hidden === hidden ? previous : { bottom, hidden })
    }
    function schedule() { if (!frame && !disposed) frame = requestAnimationFrame(measure) }
    const mutation = new MutationObserver(schedule)
    mutation.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'class', 'style', 'hidden'] })
    window.addEventListener('resize', schedule)
    window.addEventListener('scroll', schedule, true)
    window.visualViewport?.addEventListener('resize', schedule)
    window.visualViewport?.addEventListener('scroll', schedule)
    schedule()
    return () => {
      disposed = true; cancelAnimationFrame(frame); resize.disconnect(); mutation.disconnect()
      window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true)
      window.visualViewport?.removeEventListener('resize', schedule); window.visualViewport?.removeEventListener('scroll', schedule)
    }
  }, [route])
  return placement
}
