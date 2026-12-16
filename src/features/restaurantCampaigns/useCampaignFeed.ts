import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { campaignApi } from './campaignApi'
import type { CampaignPage } from './CampaignPage'

// The caller keys its component by restaurant, locale and auth scope.
export function useCampaignFeed(rid: number, publicRead: boolean) {
  const [page, setPage] = useState<CampaignPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<'denied' | 'loadFailed' | null>(null)
  const request = useRef<AbortController | null>(null)
  async function load(beforeId?: number) {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    setLoading(true); setError(null)
    if (!beforeId) setPage(null)
    try {
      const next = await campaignApi.list(rid, publicRead, beforeId, controller.signal)
      if (!controller.signal.aborted) setPage(old => ({ ...next, items: beforeId ? [...(old?.items ?? []).filter(item => !next.items.some(n => n.id === item.id)), ...next.items] : next.items }))
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof ApiError && [401, 403].includes(e.statusCode) ? 'denied' : 'loadFailed')
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }
  useEffect(() => { void load(); return () => request.current?.abort() }, [rid, publicRead])
  return { page, loading, error, reload: () => load(), more: () => page?.nextBeforeId ? load(page.nextBeforeId) : Promise.resolve() }
}
