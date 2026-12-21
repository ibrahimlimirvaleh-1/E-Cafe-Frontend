import { lazy, Suspense, useState, type ComponentProps, type ComponentType } from 'react'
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
  const createPage = () => lazy<T>(async () => {
      try { return await withRequestDeadline(undefined, 30_000, load) }
      catch { throw new RouteChunkError() }
    }) as ComponentType<ComponentProps<T>>
  // React.lazy does not call the loader until navigation renders this route.
  let cachedPage = createPage()
  return function LazyRoute(props: ComponentProps<T>) {
    const [{ Page, attempt }, setPage] = useState(() => ({ Page: cachedPage, attempt: 0 }))
    const retry = () => { cachedPage = createPage(); setPage(current => ({ Page: cachedPage, attempt: current.attempt + 1 })) }
    return <ChunkBoundary key={attempt} retry={retry}><Suspense fallback={<RouteLoading />}><Page {...props} /></Suspense></ChunkBoundary>
  }
}
