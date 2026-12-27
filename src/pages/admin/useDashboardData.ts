import { useCallback, useEffect, useState } from 'react'
import { getDashboard, type DashboardPeriod, type DashboardPaymentMode, type DashboardResponse, type DashboardView } from '../../shared/api/dashboardApi'
import { normalizeCaughtApiError } from '../../shared/api/httpClient'
import type { CurrentUser } from '../../shared/auth/jwt'
import { RoleIds } from '../../shared/auth/authz'
import type { DashboardTranslate } from './dashboardFormatting'
import type { RestaurantOption } from './types/RestaurantOption'
import { useAuth } from '../../shared/auth/AuthContext'

type ScopedResult = { key: string; identityKey: string; data: DashboardResponse }

function currentView(roleId?: string): DashboardView | null {
  if (roleId === RoleIds.PlatformAdmin) return 'platform'
  if (roleId === RoleIds.Owner) return 'owner'
  if (roleId === RoleIds.Manager) return 'manager'
  return null
}

function customRangeError(period: DashboardPeriod, from: string, to: string): 'missing' | 'invalid' | 'tooLong' | null {
  if (period !== 'custom') return null
  if (!from || !to) return 'missing'
  const parse = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
    const date = new Date(`${value}T00:00:00Z`)
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null
  }
  const first = parse(from)
  const last = parse(to)
  if (!first || !last || first.getUTCFullYear() < 2000 || last.getUTCFullYear() > 2100 || first > last) return 'invalid'
  return (last.getTime() - first.getTime()) / 86_400_000 + 1 > 92 ? 'tooLong' : null
}

export function useDashboardData(user: CurrentUser | null, t: DashboardTranslate, enabled = true) {
  const auth = useAuth()
  const view = currentView(user?.roleId)
  const [period, setPeriod] = useState<DashboardPeriod>(() => view === 'manager' ? 'today' : 'week')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [paymentMode, setPaymentMode] = useState<DashboardPaymentMode>('real')
  const [selection, setSelection] = useState<{ key: string; id: number | null; option?: RestaurantOption } | null>(null)
  const [pageIndex, setPageIndex] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [result, setResult] = useState<ScopedResult | null>(null)
  const [overviewError, setOverviewError] = useState<{ key: string; message: string } | null>(null)
  const [metadataFailure, setMetadataFailure] = useState<{ key: string; message: string; blocked: boolean } | null>(null)
  const [loading, setLoading] = useState(true)
  const [metadata, setMetadata] = useState<{ key: string; data: DashboardResponse } | null>(null)

  const profileRestaurantId = user?.restaurantId ?? ''
  // Platform admin is a global profile in accessProfiles.ts; only staff profiles carry a restaurant scope.
  const fixedRestaurantScope = view === 'manager' || (view === 'owner' && Boolean(profileRestaurantId))
  const parsedRestaurantId = /^[1-9]\d*$/.test(profileRestaurantId) ? Number(profileRestaurantId) : 0
  const invalidRestaurantScope = fixedRestaurantScope && (parsedRestaurantId <= 0 || parsedRestaurantId > 2147483647)
  const missingRestaurantScope = auth.isProfileVerified && invalidRestaurantScope
  const scopeReady = auth.isProfileVerified && !invalidRestaurantScope
  const identityKey = JSON.stringify([auth.scopeRevision, user?.userId, view, user?.restaurantId])
  const currentSelection = selection?.key === identityKey ? selection : null
  const restaurantId = fixedRestaurantScope
    ? (invalidRestaurantScope ? null : parsedRestaurantId)
    : currentSelection?.id ?? null
  const effectivePaymentMode = view === 'manager' ? 'real' : paymentMode
  const dateError = customRangeError(period, from, to)
  const validCustomRange = dateError === null
  const canLoad = Boolean(view && scopeReady && validCustomRange)
  const queryKey = JSON.stringify([identityKey, restaurantId, period, from, to, effectivePaymentMode, pageIndex])
  const currentMetadataFailure = !enabled && scopeReady && !fixedRestaurantScope && metadataFailure?.key === identityKey ? metadataFailure : null
  const reportMetadataBlocked = currentMetadataFailure?.blocked === true
  const error = enabled && overviewError?.key === queryKey
    ? overviewError.message
    : currentMetadataFailure?.blocked ? currentMetadataFailure.message : ''
  const data = canLoad && result?.key === queryKey ? result.data : null
  const options = scopeReady && !reportMetadataBlocked ? data?.restaurants ?? (metadata?.key === identityKey ? metadata.data.restaurants : result?.identityKey === identityKey ? result.data.restaurants : []) : []
  const selectedOption = reportMetadataBlocked ? undefined : currentSelection?.option
  const refresh = useCallback(() => setReloadKey((value) => value + 1), [])

  useEffect(() => {
    setPageIndex(1)
    setPeriod(currentView(user?.roleId) === 'manager' ? 'today' : 'week')
  }, [user?.userId, user?.roleId, user?.restaurantId])

  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) refresh() }, 60_000)
    window.addEventListener('ecafe:notifications-refresh', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('ecafe:notifications-refresh', refresh)
    }
  }, [refresh])

  useEffect(() => {
    if (!view || !canLoad || !enabled || period === 'quarter' || period === 'year') return
    const controller = new AbortController()
    setLoading(true)
    setOverviewError(null)

    void getDashboard({
      view,
      restaurantId: restaurantId ?? undefined,
      period,
      from: period === 'custom' ? from : undefined,
      to: period === 'custom' ? to : undefined,
      paymentMode: effectivePaymentMode,
      pageIndex,
    }, controller.signal).then((response) => {
      if (controller.signal.aborted) return
      if (response.view !== view || response.paymentMode !== effectivePaymentMode) {
        throw new Error(t('dashboard.error.mismatch'))
      }
      setResult({ key: queryKey, identityKey, data: response })
    }).catch((caught) => {
      if (!controller.signal.aborted) {
        setOverviewError({ key: queryKey, message: normalizeCaughtApiError(caught, t('dashboard.error.load')).message })
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })

    return () => controller.abort()
  }, [view, canLoad, enabled, restaurantId, period, from, to, effectivePaymentMode, pageIndex, queryKey, identityKey, reloadKey, t])

  useEffect(() => {
    if (enabled || !view || !scopeReady || fixedRestaurantScope) return
    const controller = new AbortController()
    void getDashboard({ view, period: 'today', paymentMode: 'real', pageIndex: 1 }, controller.signal).then(response => {
      if (controller.signal.aborted) return
      if (response.view !== view || response.paymentMode !== 'real') throw Error(t('dashboard.error.mismatch'))
      setMetadata({ key: identityKey, data: response })
      setMetadataFailure(null)
      setSelection(previous => {
        if (previous?.key !== identityKey) return previous
        const option = response.restaurants.find(item => item.id === previous.id)
        return option ? { ...previous, option } : previous
      })
    }).catch(caught => {
      if (controller.signal.aborted) return
      const { statusCode, message } = normalizeCaughtApiError(caught, t('dashboard.error.load'))
      const blocked = statusCode === undefined || statusCode < 500 || statusCode >= 600
      // A server outage is not evidence that a previous access denial was lifted.
      setMetadataFailure(previous => !blocked && previous?.key === identityKey && previous.blocked ? previous : { key: identityKey, message, blocked })
      if (blocked) {
        setMetadata(null)
        setResult(previous => previous?.identityKey === identityKey ? null : previous)
        setSelection(previous => previous?.key === identityKey ? { key: identityKey, id: previous.id } : previous)
      }
    })
    return () => controller.abort()
  }, [enabled, view, scopeReady, fixedRestaurantScope, identityKey, t, reloadKey])

  function changeRestaurant(id: number | null) {
    if (fixedRestaurantScope || !scopeReady || reportMetadataBlocked) return
    setSelection({ key: identityKey, id, option: options.find(option => option.id === id) })
    setPageIndex(1)
  }

  function changePeriod(next: DashboardPeriod) {
    setPeriod(next)
    setPageIndex(1)
  }

  function changePaymentMode(next: DashboardPaymentMode) {
    setPaymentMode(next)
    setPageIndex(1)
  }

  function changeFrom(value: string) {
    setFrom(value)
    setPageIndex(1)
  }

  function changeTo(value: string) {
    setTo(value)
    setPageIndex(1)
  }

  return {
    view,
    identityKey,
    data,
    options,
    selectedOption,
    error,
    metadataUnavailable: Boolean(currentMetadataFailure && !reportMetadataBlocked),
    reportMetadataBlocked,
    loading,
    canLoad,
    scopeReady,
    fixedRestaurantScope,
    missingRestaurantScope,
    validCustomRange,
    dateError,
    filters: { period, from, to, paymentMode, restaurantId },
    changeRestaurant,
    changePeriod,
    changePaymentMode,
    changeFrom,
    changeTo,
    setPageIndex,
    refresh,
  }
}

export type DashboardState = ReturnType<typeof useDashboardData>
