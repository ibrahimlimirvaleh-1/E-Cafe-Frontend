import { useEffect, useRef, useState } from 'react'
import type { CancelOrderItemsRequest } from '../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { i18n } from '../../shared/i18n/i18n'
import { buildItemCancellation, itemCancellationOutcome, readItemCancellationIntent, type ItemCancellationIntent, type ItemCancellationOrder } from './orderItemCancellation'

export function useOrderItemCancellation<T extends ItemCancellationOrder>(scope: string,
  request: (orderId: number, body: CancelOrderItemsRequest) => Promise<T>,
  getOrder: (orderId: number) => Promise<T>, onComplete: (order: T) => void, revalidate: () => void) {
  const auth = useAuth()
  const claims = decodeJwtPayload(getAccessToken() || '')
  const owner = `${auth.scopeRevision}:${scope}`
  const key = `ecafe.itemCancellation.v1:${auth.user?.userId}:${claims?.sessionId ?? auth.scopeRevision}:${claims?.sessionVersion ?? ''}:${auth.user?.roleId}:${scope}`
  const [state, setState] = useState<{ owner: string; pending: ItemCancellationIntent | null; order: T | null; visible: boolean }>(() => ({ owner, pending: readItemCancellationIntent(key), order: null, visible: false }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ owner: string; message: string; tone: 'success' | 'warning' } | null>(null)
  const currentRef = useRef(owner)
  const mounted = useRef(false)
  const flight = useRef<symbol | null>(null)
  currentRef.current = owner
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    setState({ owner, pending: readItemCancellationIntent(key), order: null, visible: false })
    setBusy(false); setError(''); flight.current = null
  }, [owner, key])
  const active = state.owner === owner ? state : null
  const isCurrent = () => mounted.current && currentRef.current === owner && Boolean(auth.user) &&
    auth.isCurrentSession(auth.user!.userId, auth.scopeRevision.split(':')[0], auth.user!.roleId, auth.user!.restaurantId || '')

  function open(order: T) {
    if (flight.current || active?.pending && active.pending.orderId !== order.id || (!active?.pending && !order.canCancel && !order.canRequestCancellation)) return
    setError('')
    setNotice(null)
    setState({ owner, pending: active?.pending ?? null, order, visible: true })
  }
  async function resume() {
    if (!active?.pending || flight.current) return
    const token = Symbol(); flight.current = token; setBusy(true); setNotice(null)
    try {
      const order = await getOrder(active.pending.orderId)
      if (!isCurrent()) return
      if (order.id !== active.pending.orderId || order.restaurantId !== active.pending.restaurantId || order.tableSessionId !== active.pending.tableSessionId) throw new Error('Invalid order scope')
      setState({ ...active, order, visible: true }); setError(i18n.t('ui.itemCancel.uncertain'))
    } catch (caught) {
      if (isCurrent()) {
        if (caught instanceof ApiError && [401, 403, 404].includes(caught.statusCode)) {
          sessionStorage.removeItem(key)
          setState({ owner, pending: null, order: null, visible: false })
        }
        setNotice({ owner, message: normalizeCaughtApiError(caught, i18n.t('ui.itemCancel.uncertain')).message, tone: 'warning' })
      }
    } finally { if (flight.current === token) { flight.current = null; if (isCurrent()) setBusy(false) } }
  }
  async function submit(reason: string, items: CancelOrderItemsRequest['items']) {
    if (!active?.order || flight.current || !isCurrent()) return
    const intent = active.pending ?? buildItemCancellation(active.order, reason, items, crypto.randomUUID())
    if (!intent) { setError(i18n.t('ui.itemCancel.invalid')); return }
    try { sessionStorage.setItem(key, JSON.stringify(intent)) } catch { setError(i18n.t('ui.itemCancel.storage')); return }
    const token = Symbol(); flight.current = token; setBusy(true); setError('')
    setState({ ...active, pending: intent })
    try {
      const order = await request(intent.orderId, intent.body)
      if (!isCurrent()) return
      const outcome = itemCancellationOutcome(order, intent)
      if (!outcome) throw new Error('Unconfirmed cancellation response')
      sessionStorage.removeItem(key)
      setState({ owner, pending: null, order: null, visible: false })
      setNotice({ owner, message: i18n.t(`ui.itemCancel.${outcome}`), tone: outcome === 'resolved' ? 'warning' : 'success' })
      onComplete(order)
    } catch (caught) {
      if (!isCurrent()) return
      if (caught instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(caught.statusCode)) {
        sessionStorage.removeItem(key)
        setState({ owner, pending: null, order: null, visible: false })
        const code = String(caught.code ?? '')
        const message = ['5129', 'OrderItemCancellationInvalid'].includes(code) ? i18n.t('ui.itemCancel.invalid')
          : ['5130', 'OrderItemCancellationConflict'].includes(code) ? i18n.t('ui.itemCancel.conflict')
            : normalizeCaughtApiError(caught, i18n.t('ui.itemCancel.conflict')).message
        setNotice({ owner, message, tone: 'warning' })
      } else {
        setState({ ...active, pending: intent })
        setError(i18n.t('ui.itemCancel.uncertain'))
      }
      revalidate()
    } finally { if (flight.current === token) { flight.current = null; if (isCurrent()) setBusy(false) } }
  }
  return { order: active?.order ?? null, visible: active?.visible ?? false, pending: active?.pending ?? null,
    blocked: Boolean(active?.visible || active?.pending || busy), busy, error,
    notice: notice?.owner === owner ? notice : null, open, resume, submit,
    close: () => { if (!flight.current) { setState(previous => ({ ...previous, visible: false, order: previous.pending ? previous.order : null })); setError('') } },
  }
}
