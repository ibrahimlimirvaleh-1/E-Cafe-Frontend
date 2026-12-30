import { useEffect, useRef, useState } from 'react'
import { ecafeApi, type SessionOrderResponse } from '../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError, type ApiErrorDetail } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { i18n } from '../../shared/i18n/i18n'
import { orderKitchenLabel, orderStatusId } from '../../shared/lib/orderStatus'

const readyStatuses: readonly number[] = [orderStatusId.ready, orderStatusId.served, orderStatusId.closed]
const deniedStatuses = [401, 403, 404]

export function useWaiterOrderReady(userId: string, restaurantId: string, sessionId: number,
  onChanged: () => void, onNotice: (notice: string) => void) {
  const { scopeRevision, isCurrentSession } = useAuth()
  const [busyId, setBusyId] = useState<number | null>(null)
  const [checkId, setCheckId] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [details, setDetails] = useState<ApiErrorDetail[]>([])
  const [blocked, setBlocked] = useState<ReadonlySet<number>>(new Set())
  const inFlight = useRef<AbortController | null>(null)
  useEffect(() => () => inFlight.current?.abort(), [])

  function showError(cause: unknown, fallback: string) {
    const feedback = normalizeCaughtApiError(cause, fallback)
    setError(feedback.message)
    setDetails(feedback.details)
  }

  async function run(id: number, readOnly = false) {
    if (inFlight.current || blocked.has(id) || (readOnly ? checkId !== id : checkId !== null)) return
    const controller = new AbortController()
    const current = () => !controller.signal.aborted &&
      isCurrentSession(userId, scopeRevision.split(':')[0], RoleIds.Waiter, restaurantId)
    if (!current()) return
    inFlight.current = controller
    setBusyId(id)
    setError('')
    setDetails([])
    onNotice('')

    const matches = (order: SessionOrderResponse) =>
      order.id === id && order.restaurantId === Number(restaurantId) && order.tableSessionId === sessionId
    const confirmed = (order: SessionOrderResponse) =>
      matches(order) && order.usesWaiterPreparation && readyStatuses.includes(order.statusId)
    const block = () => setBlocked(ids => new Set(ids).add(id))
    const complete = (order: SessionOrderResponse) => {
      block()
      setCheckId(null)
      onNotice(order.statusId === orderStatusId.ready ? i18n.t('ui.waiterPreparation.confirmed', { id })
        : `${i18n.t('ui.pages.staff.waiter_session_orders_page.sifaris_96cfd8')}${id}: ${orderKitchenLabel(order.statusId, order.sentToKitchenAt)}`)
    }
    const deny = () => {
      block()
      setCheckId(null)
      setError(i18n.t('ui.waiterPreparation.unavailable'))
    }

    try {
      let conflict: ApiError | null = null
      if (!readOnly) {
        try {
          const order = await ecafeApi.tableSessions.markOrderReady(restaurantId, sessionId, id, controller.signal)
          if (!current()) return
          if (confirmed(order)) { complete(order); return }
        } catch (cause) {
          if (!current()) return
          if (cause instanceof ApiError && deniedStatuses.includes(cause.statusCode)) { deny(); return }
          if (cause instanceof ApiError && [400, 422].includes(cause.statusCode)) {
            showError(cause, i18n.t('ui.waiterPreparation.failed'))
            return
          }
          if (cause instanceof ApiError && cause.statusCode === 409) conflict = cause
        }
      }

      // An ambiguous POST is reconciled by a scoped GET, never by an automatic repeat POST.
      try {
        const order = await ecafeApi.tableSessions.getOrder(restaurantId, sessionId, id, controller.signal)
        if (!current()) return
        if (!matches(order)) throw new Error('Unexpected order scope')
        if (confirmed(order)) { complete(order); return }
        setCheckId(null)
        if (conflict) showError(conflict, i18n.t('ui.waiterPreparation.failed'))
        else setError(i18n.t('ui.waiterPreparation.notConfirmed'))
      } catch (cause) {
        if (!current()) return
        if (cause instanceof ApiError && deniedStatuses.includes(cause.statusCode)) { deny(); return }
        setCheckId(id)
        setError(i18n.t('ui.waiterPreparation.unknown', { id }))
      }
    } finally {
      inFlight.current = null
      if (current()) {
        setBusyId(null)
        onChanged()
      }
    }
  }

  return { busyId, checkId, error, details, blocked, run }
}
