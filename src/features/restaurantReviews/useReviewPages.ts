import { useEffect, useRef, useState } from 'react'

export function useReviewPages<T, C extends number | string, P extends { items: T[]; nextBeforeId: C | null }>(loader: (signal: AbortSignal, beforeId?: C) => Promise<P>, id: (item: T) => number | string) {
  const [data, setData] = useState<P | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(false)
  const active = useRef(false), request = useRef<AbortController | null>(null), dataRef = useRef<P | null>(null), loaderRef = useRef(loader)
  const loadedPages = useRef(0)
  loaderRef.current = loader
  const appendPage = (previous: P, page: P): P =>
    ({ ...page, items: [...previous.items.filter(old => !page.items.some(next => id(next) === id(old))), ...page.items] })
  async function load(beforeId?: C, parentSignal?: AbortSignal, keepLoadedPages = false): Promise<P> {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    const targetDepth = keepLoadedPages ? loadedPages.current : 1
    const cancel = () => controller.abort(parentSignal?.reason)
    if (parentSignal?.aborted) cancel(); else parentSignal?.addEventListener('abort', cancel, { once: true })
    if (active.current) {
      setLoading(true); setError(false)
      if (!beforeId && !keepLoadedPages) { dataRef.current = null; loadedPages.current = 0; setData(null) }
    }
    async function readPage(cursor?: C) {
      controller.signal.throwIfAborted()
      const page = await loaderRef.current(controller.signal, cursor)
      controller.signal.throwIfAborted()
      return page
    }
    try {
      const page = await readPage(beforeId)
      const previous = beforeId ? dataRef.current : null
      let result = previous ? appendPage(previous, page) : page
      let depth = previous ? loadedPages.current + 1 : 1
      // Re-read fresh cursors and publish only after all previously loaded pages succeed.
      while (depth < targetDepth && result.nextBeforeId !== null) {
        result = appendPage(result, await readPage(result.nextBeforeId))
        depth++
      }
      if (!active.current || request.current !== controller) throw new DOMException('Review scope changed', 'AbortError')
      loadedPages.current = depth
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
  return {
    data, loading, error,
    reload: (signal?: AbortSignal) => load(undefined, signal),
    refreshLoaded: (signal?: AbortSignal) => load(undefined, signal, true),
    more: () => !request.current && dataRef.current?.nextBeforeId ? load(dataRef.current.nextBeforeId) : Promise.resolve(dataRef.current),
  }
}
