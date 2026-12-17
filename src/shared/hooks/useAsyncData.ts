import { useEffect, useRef, useState } from 'react'
import { normalizeCaughtApiError } from '../api/httpClient'

type AsyncState<T> = {
  data: T
  error: string
  isLoading: boolean
}

export function useAsyncData<T>(loader: (signal: AbortSignal) => Promise<T>, initialData: T, dependencies: unknown[] = [], enabled = true): AsyncState<T> {
  const [data, setData] = useState(initialData)
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (!enabled) { setIsLoading(false); return }
    let isMounted = true
    const controller = new AbortController()

    setIsLoading(true)
    setError('')

    Promise.resolve().then(() => { controller.signal.throwIfAborted(); return loader(controller.signal) })
      .then((result) => {
        if (isMounted) {
          setData(result)
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(normalizeCaughtApiError(err, 'Məlumat yüklənmədi.').message)
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false)
        }
      })

    return () => {
      isMounted = false
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...dependencies, enabled])

  return { data, error, isLoading }
}

export function useKeyedAsyncData<T>(
  loader: (signal: AbortSignal) => Promise<T>,
  initialData: T,
  scopeKey: string,
  dependencies: unknown[],
) {
  const initialDataRef = useRef(initialData)
  const { data: result, error, isLoading } = useAsyncData(
    signal => loader(signal).then((data) => ({ scopeKey, data, loaded: true })),
    { scopeKey: '', data: initialDataRef.current, loaded: false },
    [scopeKey, ...dependencies],
  )
  const hasCurrentData = result.loaded && result.scopeKey === scopeKey

  return {
    data: hasCurrentData ? result.data : initialDataRef.current,
    error,
    hasData: hasCurrentData,
    isLoading: !hasCurrentData && isLoading,
    isRefreshing: hasCurrentData && isLoading,
  }
}
