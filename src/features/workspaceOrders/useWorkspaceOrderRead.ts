import { useEffect, useRef, useState } from 'react'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { i18n } from '../../shared/i18n/i18n'

export function useWorkspaceOrderRead<T>(key: string, enabled: boolean, revision: number, load: (signal: AbortSignal) => Promise<T>) {
  const { user, scopeRevision, isCurrentSession } = useAuth()
  const owner = JSON.stringify([scopeRevision, user?.userId, user?.roleId, user?.restaurantId, key])
  const ownerRef = useRef(owner); ownerRef.current = owner
  const loadRef = useRef(load); loadRef.current = load
  const [result, setResult] = useState<{ owner: string; data: T } | null>(null)
  const [status, setStatus] = useState({ owner, loading: enabled, error: '', denied: false, missing: false })
  useEffect(() => {
    if (!enabled || !user) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted && ownerRef.current === owner &&
      isCurrentSession(user.userId, scopeRevision.split(':')[0], user.roleId, user.restaurantId || '')
    setStatus({ owner, loading: true, error: '', denied: false, missing: false })
    void loadRef.current(controller.signal).then(data => { if (current()) setResult({ owner, data }) }).catch(caught => {
      if (!current()) return
      const denied = caught instanceof ApiError && [401, 403].includes(caught.statusCode)
      const missing = caught instanceof ApiError && caught.statusCode === 404
      if (denied || missing) setResult(null)
      setStatus({ owner, loading: false, denied, missing, error: denied ? i18n.t('ui.panelOrders.denied') : missing ? i18n.t('ui.panelOrders.notFound') : normalizeCaughtApiError(caught, i18n.t('ui.panelOrders.loadFailed')).message })
    }).finally(() => { if (current()) setStatus(previous => ({ ...previous, loading: false })) })
    return () => controller.abort()
  }, [owner, enabled, revision, isCurrentSession, scopeRevision, user?.userId, user?.roleId, user?.restaurantId])
  const active = enabled && status.owner === owner
  const data = enabled && result?.owner === owner && !(active && (status.denied || status.missing)) ? result.data : null
  return { data, loading: enabled && (!active || status.loading) && data === null, refreshing: active && status.loading && data !== null,
    error: active ? status.error : '', denied: active && status.denied, missing: active && status.missing }
}
