import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, FilePenLine, Info } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission, RoleIds } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { createDashboardFormatters, formatDashboardMoment, getDashboardLocale } from '../../pages/admin/dashboardFormatting'
import { closedSaleCorrectionApi, CLOSED_SALE_CORRECTION_REASON_LIMIT, closedSaleCorrectionKinds, correctionCanRetry, isClosedSaleCorrectionKind, isClosedSaleCorrectionReason, parseCorrectionRequest } from './closedSaleCorrectionApi'
import type { ClosedSaleCorrectionReceipt } from './types/ClosedSaleCorrectionReceipt'
import type { ClosedSaleCorrectionRequest } from './types/ClosedSaleCorrectionRequest'
import './closed-sale-correction.css'

export function ClosedSaleCorrectionEntry({ restaurantId, orderId, timeZone }: { restaurantId: number; orderId: number; timeZone: string }) {
  const auth = useAuth(), user = auth.user
  const sessionId = decodeJwtPayload(getAccessToken())?.sessionId
  if (user?.roleId !== RoleIds.Manager || !auth.isProfileVerified || user.restaurantId !== String(restaurantId) ||
    !hasPermission(user, 'ManagePayments') || typeof sessionId !== 'string' || !sessionId) return null
  const scope = JSON.stringify([user.userId, sessionId, restaurantId, orderId])
  return <CorrectionForm key={`${auth.scopeRevision}:${scope}`} restaurantId={restaurantId} orderId={orderId} timeZone={timeZone}
    storageKey={`ecafe.closed-sale-correction.v1:${scope}`} sessionId={sessionId} />
}

function CorrectionForm({ restaurantId, orderId, storageKey, sessionId, timeZone }: { restaurantId: number; orderId: number; storageKey: string; sessionId: string; timeZone: string }) {
  const { t, i18n } = useTranslation()
  const auth = useAuth()
  const [revision, setRevision] = useState(0)
  const [lineId, setLineId] = useState(0)
  const [quantity, setQuantity] = useState('1')
  const [kind, setKind] = useState<ClosedSaleCorrectionRequest['kind']>(closedSaleCorrectionKinds[0])
  const [reason, setReason] = useState('')
  const [proposal, setProposal] = useState<Omit<ClosedSaleCorrectionRequest, 'requestId'>>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [mayRetry, setMayRetry] = useState(false)
  const [receipt, setReceipt] = useState<ClosedSaleCorrectionReceipt>()
  const [recovery] = useState(() => {
    try {
      const value = sessionStorage.getItem(storageKey)
      return { request: value ? parseCorrectionRequest(JSON.parse(value)) : null, unavailable: false }
    } catch { return { request: null, unavailable: true } }
  })
  const [pending, setPending] = useState(recovery.request)
  const headingId = useId(), quantityLabelId = useId(), limitId = useId()
  const reviewHeading = useRef<HTMLHeadingElement>(null), productField = useRef<HTMLSelectElement>(null)
  const returnToEdit = useRef(false)
  const mounted = useRef(true), locked = useRef(false)
  const context = useWorkspaceOrderRead(`closed-sale-correction:${restaurantId}:${orderId}`, true, revision,
    signal => closedSaleCorrectionApi.context(restaurantId, orderId, signal))
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => {
    if (proposal) reviewHeading.current?.focus()
    else if (returnToEdit.current) {
      returnToEdit.current = false
      productField.current?.focus()
    }
  }, [proposal])
  const current = () => mounted.current && decodeJwtPayload(getAccessToken())?.sessionId === sessionId &&
    auth.isCurrentSession(auth.user!.userId, auth.scopeRevision.split(':')[0], RoleIds.Manager, String(restaurantId))
  const locale = getDashboardLocale(i18n.resolvedLanguage), formats = createDashboardFormatters(locale)
  const tr = (key: string) => t(`ui.saleCorrection.${key}`)
  const lines = context.data?.lines ?? []
  const line = lines.find(item => item.orderItemId === lineId) ?? lines[0]
  const amount = /^\d+$/.test(quantity) ? Number(quantity) : 0
  const note = reason.trim()
  const valid = Boolean(line && context.data?.canRecord && !context.error && !context.refreshing &&
    Number.isSafeInteger(amount) && amount > 0 && amount <= line.remainingQuantity &&
    isClosedSaleCorrectionReason(note))
  const proposalCurrent = !proposal || proposal.orderItemId === line?.orderItemId && proposal.expectedRemainingQuantity === line.remainingQuantity
  const proposalProduct = proposal ? lines.find(item => item.orderItemId === proposal.orderItemId)?.product : undefined

  function clearIntent(request: ClosedSaleCorrectionRequest) {
    if (!current()) return
    const stored = sessionStorage.getItem(storageKey)
    if (!stored || parseCorrectionRequest(JSON.parse(stored)).requestId !== request.requestId) throw Error('Correction intent changed')
    sessionStorage.removeItem(storageKey)
    setPending(null)
    setMayRetry(false)
  }

  function accepted(result: ClosedSaleCorrectionReceipt, request: ClosedSaleCorrectionRequest) {
    if (!current()) return
    clearIntent(request)
    setReceipt(result)
    setReason('')
    setQuantity('1')
    setMessage('')
    setRevision(value => value + 1)
  }

  async function run(work: () => Promise<void>) {
    if (locked.current || !current()) return
    locked.current = true
    setBusy(true)
    setMessage('')
    try { await work() } catch { if (current()) setMessage('checkUncertain') }
    finally { locked.current = false; if (current()) setBusy(false) }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!valid || !line || !proposalCurrent || pending || recovery.unavailable) return
    if (!proposal) {
      setProposal({ orderItemId: line.orderItemId, quantity: amount, expectedRemainingQuantity: line.remainingQuantity, kind, reason: note })
      return
    }
    void run(async () => {
      if (sessionStorage.getItem(storageKey)) throw Error('Pending correction')
      const request = parseCorrectionRequest({ requestId: crypto.randomUUID(), ...proposal })
      sessionStorage.setItem(storageKey, JSON.stringify(request))
      setPending(request)
      setProposal(undefined)
      setReceipt(undefined)
      const latest = await closedSaleCorrectionApi.context(restaurantId, orderId)
      if (!current()) return
      if (!correctionCanRetry(latest, request)) {
        clearIntent(request)
        setMessage('stale')
        setRevision(value => value + 1)
        return
      }
      accepted(await closedSaleCorrectionApi.record(restaurantId, orderId, request), request)
    })
  }

  async function lookup(request: ClosedSaleCorrectionRequest) {
    try { return await closedSaleCorrectionApi.byRequest(restaurantId, orderId, request) }
    catch (error) {
      if (error instanceof ApiError && error.statusCode === 404 && error.code === 'ClosedSaleCorrectionRequestNotFound') return null
      throw error
    }
  }

  function checkResult(request: ClosedSaleCorrectionRequest) {
    void run(async () => {
      setMayRetry(false)
      const existing = await lookup(request)
      if (!current()) return
      if (existing) { accepted(existing, request); return }
      const latest = await closedSaleCorrectionApi.context(restaurantId, orderId)
      if (!current()) return
      if (correctionCanRetry(latest, request)) { setMayRetry(true); setMessage('notRecorded'); return }
      // A changed quantity and a second authoritative absence rule out our earlier write.
      const settled = await lookup(request)
      if (!current()) return
      if (settled) { accepted(settled, request); return }
      clearIntent(request)
      setRevision(value => value + 1)
      setMessage('stale')
    })
  }

  function retry(request: ClosedSaleCorrectionRequest) {
    if (!mayRetry) return
    void run(async () => {
      setMayRetry(false)
      const latest = await closedSaleCorrectionApi.context(restaurantId, orderId)
      if (!current()) return
      if (!correctionCanRetry(latest, request)) { setMessage('checkUncertain'); return }
      const stored = sessionStorage.getItem(storageKey)
      if (!stored || JSON.stringify(parseCorrectionRequest(JSON.parse(stored))) !== JSON.stringify(request)) throw Error('Correction intent changed')
      accepted(await closedSaleCorrectionApi.record(restaurantId, orderId, request), request)
    })
  }

  if (context.denied || context.missing || context.loading ||
    !context.data?.canRecord && !pending && !receipt && !message && !context.error && !recovery.unavailable) return null

  return <section className="closed-sale-correction" aria-labelledby={headingId}>
    <header className="closed-sale-correction-heading">
      <span><FilePenLine size={18} aria-hidden="true" /></span>
      <h2 id={headingId}>{tr('title')}</h2>
    </header>
    {context.error || message || recovery.unavailable ? <div className="closed-sale-correction-status">
      {context.error ? <div role="status"><p>{tr('loadFailed')}</p><Button type="button" variant="secondary" disabled={busy} onClick={() => setRevision(value => value + 1)}>{t('ui.panelOrders.retry')}</Button></div> : null}
      {message ? <StatusMessage tone="warning" dismissible={false} autoHideMs={false}>{tr(message)}</StatusMessage> : null}
      {recovery.unavailable ? <StatusMessage tone="danger" dismissible={false} autoHideMs={false}>{tr('recoveryUnavailable')}</StatusMessage> : null}
    </div> : null}
    {receipt ? <div className="closed-sale-correction-receipt" role="status">
      <strong>{tr('recorded')} #{receipt.id}</strong>
      <span>{formatDashboardMoment(receipt.recordedAtUtc, locale, timeZone)}</span>
      <dl>
        <div><dt>{t('ui.paymentsReports.metric.salesAdjustment')}</dt><dd>{formats.money.format(receipt.salesAdjustment)}</dd></div>
        <div><dt>{t('ui.paymentsReports.metric.commissionAdjustment')}</dt><dd>{formats.commissionMoney.format(receipt.commissionAdjustment)}</dd></div>
        <div><dt>{tr('remaining')}</dt><dd>{formats.number.format(receipt.remainingQuantity)}</dd></div>
      </dl>
    </div> : null}
    {pending ? <div className="closed-sale-correction-actions">
      <Button type="button" variant="secondary" disabled={busy} onClick={() => checkResult(pending)}>{tr('checkResult')}</Button>
      {mayRetry ? <Button type="button" disabled={busy} onClick={() => retry(pending)}>{tr('retrySame')}</Button> : null}
    </div> : context.data?.canRecord && line && !context.error && !recovery.unavailable ? <form onSubmit={submit}>
      {proposal ? <div className="closed-sale-correction-review">
        <h3 ref={reviewHeading} tabIndex={-1}>{tr('reviewHeading')}</h3>
        <dl className="closed-sale-correction-summary">
          <div><dt>{tr('product')}</dt><dd>{proposalProduct ?? '-'}</dd></div>
          <div><dt>{tr('quantity')}</dt><dd>{formats.number.format(proposal.quantity)}</dd></div>
          <div className="closed-sale-correction-summary-kind"><dt>{t('ui.paymentsReports.column.adjustmentKind')}</dt><dd>{t(`ui.operationalReports.value.${proposal.kind}`)}</dd></div>
          <div className="closed-sale-correction-reason"><dt>{tr('reason')}</dt><dd>{proposal.reason}</dd></div>
        </dl>
        <p className="closed-sale-correction-notice" role={proposalCurrent ? undefined : 'status'}>
          <Info size={16} aria-hidden="true" />{tr(proposalCurrent ? 'accountingOnly' : 'stale')}
        </p>
      </div> : <fieldset disabled={busy || context.refreshing}>
        <label>{tr('product')}<select ref={productField} value={line.orderItemId} onChange={event => { setLineId(Number(event.target.value)); setQuantity('1') }}>
          {lines.map(item => <option key={item.orderItemId} value={item.orderItemId}>{item.product}</option>)}
        </select></label>
        <label>
          <span id={quantityLabelId}>{tr('quantity')}</span>
          <input type="number" inputMode="numeric" min={1} max={line.remainingQuantity} required
            aria-labelledby={quantityLabelId} aria-describedby={limitId} value={quantity} onChange={event => setQuantity(event.target.value)} />
          <small id={limitId}>{tr('remaining')}: <strong>{formats.number.format(line.remainingQuantity)}</strong></small>
        </label>
        <label>{t('ui.paymentsReports.column.adjustmentKind')}<select value={kind} onChange={event => {
          const selected = event.target.value
          if (isClosedSaleCorrectionKind(selected)) setKind(selected)
        }}>
          {closedSaleCorrectionKinds.map(option => <option key={option} value={option}>{t(`ui.operationalReports.value.${option}`)}</option>)}
        </select></label>
        <label className="closed-sale-correction-reason">{tr('reason')}<input type="text" required maxLength={CLOSED_SALE_CORRECTION_REASON_LIMIT} value={reason} onChange={event => setReason(event.target.value)} /></label>
      </fieldset>}
      <div className="closed-sale-correction-actions">
        {proposal ? <Button type="button" variant="secondary" disabled={busy} onClick={() => { returnToEdit.current = true; setProposal(undefined) }}>{tr('back')}</Button> : null}
        <Button type="submit" disabled={busy || !valid || !proposalCurrent}>{tr(proposal ? 'confirm' : 'review')}{proposal ? null : <ArrowRight size={16} aria-hidden="true" />}</Button>
      </div>
    </form> : null}
  </section>
}
