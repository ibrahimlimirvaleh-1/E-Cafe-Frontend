import { useEffect, useRef, useState } from 'react'

export function useFeedbackRefresh(busy: boolean) {
  const [revision, setRevision] = useState(0)
  const active = useRef(busy), queued = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  active.current = busy
  useEffect(() => {
    if (busy || !queued.current) return
    timer.current = setTimeout(() => {
      timer.current = null
      if (active.current || document.visibilityState !== 'visible') return
      queued.current = false; active.current = true; setRevision(value => value + 1)
    }, 150)
    return () => { if (timer.current !== null) clearTimeout(timer.current); timer.current = null }
  }, [busy, revision])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      queued.current = true
      if (active.current || timer.current !== null) return
      timer.current = setTimeout(() => {
        timer.current = null
        if (active.current || document.visibilityState !== 'visible') return
        queued.current = false; active.current = true; setRevision(value => value + 1)
      }, 150)
    }
    window.addEventListener('ecafe:notifications-refresh', refresh)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      if (timer.current !== null) clearTimeout(timer.current)
      window.removeEventListener('ecafe:notifications-refresh', refresh)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return revision
}
