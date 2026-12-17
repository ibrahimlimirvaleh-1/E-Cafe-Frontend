import { lazy, Suspense, useMemo, useState, type ComponentProps, type ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { withRequestDeadline } from '../api/requestDeadline'
import { ChunkBoundary } from './ChunkBoundary'
import { RouteChunkError } from './RouteChunkError'
import './route-loading.css'

function RouteLoading() {
  const { t } = useTranslation()
  return <div className="route-load-state" role="status">{t('ui.route.loading')}</div>
}
// This component stays inside the existing route's auth/permission guards.
export function lazyRoute<T extends ComponentType<any>>(load: () => Promise<{ default: T }>): ComponentType<ComponentProps<T>> {
  return function LazyRoute(props: ComponentProps<T>) {
    const [attempt, setAttempt] = useState(0)
    const Page = useMemo(() => lazy<T>(async () => {
      try { return await withRequestDeadline(undefined, 30_000, load) }
      catch { throw new RouteChunkError() }
    }), [attempt]) as ComponentType<ComponentProps<T>>
    return <ChunkBoundary key={attempt} retry={() => setAttempt(value => value + 1)}><Suspense fallback={<RouteLoading />}><Page {...props} /></Suspense></ChunkBoundary>
  }
}
