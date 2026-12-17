import { useEffect, useRef, useState } from 'react'

export function useReviewPages<T, C extends number | string, P extends { items: T[]; nextBeforeId: C | null }>(loader: (signal: AbortSignal, beforeId?: C) => Promise<P>, id: (item: T) => number | string) {
  const [data, setData] = useState<P | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(false)
  const active = useRef(false), request = useRef<AbortController | null>(null), dataRef = useRef<P | null>(null), loaderRef = useRef(loader)
  loaderRef.current = loader
  async function load(beforeId?: C, parentSignal?: AbortSignal): Promise<P> {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    const cancel = () => controller.abort(parentSignal?.reason)
    if (parentSignal?.aborted) cancel(); else parentSignal?.addEventListener('abort', cancel, { once: true })
    if (active.current) { setLoading(true); setError(false); if (!beforeId) { dataRef.current = null; setData(null) } }
    try {
      controller.signal.throwIfAborted()
      const page = await loaderRef.current(controller.signal, beforeId)
      controller.signal.throwIfAborted()
      if (!active.current || request.current !== controller) throw new DOMException('Review scope changed', 'AbortError')
      const result = beforeId && dataRef.current ? { ...page, items: [...dataRef.current.items.filter(old => !page.items.some(next => id(next) === id(old))), ...page.items] } as P : page
      dataRef.current = result; setData(result)
      return result
    } catch (error) {
      if (active.current && !controller.signal.aborted && request.current === controller) setError(true)
      throw error
    } finally {
      parentSignal?.removeEventListener('abort', cancel)
      if (request.current === controller) { request.current = null; if (active.current) setLoading(false) }
    }
  }
  useEffect(() => { active.current = true; void load().catch(() => {}); return () => { active.current = false; request.current?.abort() } }, [])
  return { data, loading, error, reload: (signal?: AbortSignal) => load(undefined, signal), more: () => !request.current && dataRef.current?.nextBeforeId ? load(dataRef.current.nextBeforeId) : Promise.resolve(dataRef.current) }
}
