import { useEffect, useRef, useState } from 'react'

// The owning component is keyed by restaurant, locale and auth/profile lifetime.
export function useReviewRead<T>(loader: (signal: AbortSignal) => Promise<T>) {
  const [data, setData] = useState<T | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(false)
  const active = useRef(false), request = useRef<AbortController | null>(null), currentLoader = useRef(loader)
  currentLoader.current = loader
  async function reload(parentSignal?: AbortSignal): Promise<T> {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    const cancel = () => controller.abort(parentSignal?.reason)
    if (parentSignal?.aborted) cancel(); else parentSignal?.addEventListener('abort', cancel, { once: true })
    if (active.current) { setData(null); setLoading(true); setError(false) }
    try {
      controller.signal.throwIfAborted()
      const result = await currentLoader.current(controller.signal)
      controller.signal.throwIfAborted()
      if (!active.current || request.current !== controller) throw new DOMException('Review scope changed', 'AbortError')
      setData(result)
      return result
    } catch (error) {
      if (active.current && !controller.signal.aborted && request.current === controller) setError(true)
      throw error
    } finally {
      parentSignal?.removeEventListener('abort', cancel)
      if (active.current && !controller.signal.aborted && request.current === controller) setLoading(false)
    }
  }
  useEffect(() => { active.current = true; void reload().catch(() => {}); return () => { active.current = false; request.current?.abort() } }, [])
  return { data, loading, error, reload, setData }
}
