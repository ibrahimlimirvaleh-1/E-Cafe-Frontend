import { useEffect, useState } from 'react'

const pauseKey = 'ecafe.holiday.motionPaused'
function readPaused() { try { return localStorage.getItem(pauseKey) === 'true' } catch { return false } }
export function useHolidayMotion() {
  const [paused, setPaused] = useState(readPaused)
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 600px)').matches)
  const [hidden, setHidden] = useState(() => document.hidden)
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)'), viewport = matchMedia('(max-width: 600px)')
    const updateMotion = () => setReduced(motion.matches), updateViewport = () => setMobile(viewport.matches)
    const updateVisibility = () => setHidden(document.hidden), updatePaused = () => setPaused(readPaused())
    motion.addEventListener('change', updateMotion); viewport.addEventListener('change', updateViewport)
    document.addEventListener('visibilitychange', updateVisibility); window.addEventListener('storage', updatePaused)
    return () => { motion.removeEventListener('change', updateMotion); viewport.removeEventListener('change', updateViewport); document.removeEventListener('visibilitychange', updateVisibility); window.removeEventListener('storage', updatePaused) }
  }, [])
  function toggle() {
    const next = !paused
    setPaused(next)
    try { localStorage.setItem(pauseKey, String(next)) } catch { /* The in-memory choice still applies. */ }
  }
  return { paused, reduced, hidden, mobile, toggle, running: !paused && !reduced && !hidden }
}
