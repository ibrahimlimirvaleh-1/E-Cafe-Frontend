import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { preselectionApi } from './preselectionApi'

export function useBookingPreselection(restaurantId: string) {
  const auth = useAuth(), [revision, setRevision] = useState(0)
  const enabled = /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 && auth.isAuthReady && auth.isProfileVerified && auth.user?.roleId === RoleIds.Customer
  const inFlight = useRef<symbol | null>(null), queued = useRef(false)
  const refresh = useCallback(() => {
    if (!enabled) return
    if (inFlight.current) { queued.current = true; return }
    setRevision(value => value + 1)
  }, [enabled])
  const result = useWorkspaceOrderRead(`booking-preselection:${restaurantId}`, enabled, revision, async signal => {
    const owner = Symbol(); inFlight.current = owner; queued.current = false
    try { return await preselectionApi.availability(Number(restaurantId), signal) }
    finally {
      if (inFlight.current === owner) {
        inFlight.current = null
        if (queued.current && !signal.aborted) { queued.current = false; setRevision(value => value + 1) }
      }
    }
  })
  useEffect(() => {
    if (!enabled) return
    const visible = () => { if (document.visibilityState === 'visible') refresh() }
    window.addEventListener('focus', visible); window.addEventListener('pageshow', visible); window.addEventListener('online', visible)
    document.addEventListener('visibilitychange', visible)
    return () => {
      queued.current = false
      window.removeEventListener('focus', visible); window.removeEventListener('pageshow', visible); window.removeEventListener('online', visible)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [enabled, restaurantId, auth.scopeRevision, refresh])
  const canChooseProducts = Boolean(result.data?.enabled && result.data.ready && result.data.canCreateSelection && !result.loading && !result.refreshing && !result.error)
  return { ...result, canChooseProducts, refresh }
}
