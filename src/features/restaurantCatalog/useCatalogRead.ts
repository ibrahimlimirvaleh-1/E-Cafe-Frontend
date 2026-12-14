import { useEffect, useRef, useState } from 'react'

export function useCatalogRead<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const loader = useRef(load)
  loader.current = load
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<{ key: string; attempt: number; data?: T; error?: boolean }>({ key: '', attempt: 0 })
  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setState({ key, attempt })
    loader.current(controller.signal).then(data => {
      if (current) setState({ key, attempt, data })
    }).catch(() => {
      if (current) setState({ key, attempt, error: true })
    })
    return () => { current = false; controller.abort() }
  }, [key, attempt])
  const owned = state.key === key && state.attempt === attempt
  return { data: owned ? state.data : undefined, error: owned && Boolean(state.error), loading: !owned || (!state.data && !state.error), retry: () => setAttempt(value => value + 1) }
}
