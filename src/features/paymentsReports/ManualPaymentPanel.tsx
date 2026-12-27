import { CheckCircle2, RefreshCw, Wallet } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../shared/api/httpClient'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { PaymentEntryForm } from './PaymentEntryForm'
import { manualPaymentApi } from './manualPaymentApi'
import { formatPaymentMoney, parsePaymentMoney, paymentMoneyText } from './paymentMoney'
import { useManualPaymentScope } from './useManualPaymentScope'
import { useManualPaymentOperation } from './useManualPaymentOperation'
import type { ManualPaymentPanelProps } from './types/ManualPaymentPanelProps'
import type { ManualPaymentScope } from './types/ManualPaymentScope'
import type { ManualPaymentContext } from './types/ManualPaymentContext'
import type { PaymentEntryDraft } from './types/PaymentEntryDraft'
import './payments-reports.css'

export function ManualPaymentPanel(props: ManualPaymentPanelProps) {
  const scope = useManualPaymentScope(props.restaurantId, props.tableSessionId)
  return scope ? <ManualPaymentContent key={scope.key} {...props} scope={scope} /> : null
}

function ManualPaymentContent({ scope, revision, blocked, setLock, onPaymentCheckRequiredChange, onApplied, onAccessLost, timeZone }: ManualPaymentPanelProps & { scope: ManualPaymentScope }) {
  const { t, i18n } = useTranslation()
  const text = (key: string, values?: Record<string, unknown>) => t('ui.paymentsReports.' + key, values)
  const amount = (raw: string) => formatPaymentMoney(parsePaymentMoney(raw)!, i18n.resolvedLanguage || i18n.language, context?.currencyCode || 'AZN')
  const mounted = useRef(false), scopeRef = useRef(scope), generation = useRef(0), readController = useRef<AbortController | null>(null)
  scopeRef.current = scope
  const [context, setContext] = useState<ManualPaymentContext | null>(null)
  const latestContext = useRef<ManualPaymentContext | null>(null)
  const [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<PaymentEntryDraft>({ method: 'cash', cash: '', received: '', cashConfirmed: false, posConfirmed: false })
  const current = () => mounted.current && scopeRef.current.key === scope.key && scopeRef.current.current()
  async function load(signal: AbortSignal, applied = false) {
    if (applied) readController.current?.abort()
    const own = ++generation.current
    const data = await manualPaymentApi.context(scope.restaurantId, scope.tableSessionId, signal)
    if (!current() || signal.aborted || own !== generation.current) throw new DOMException('Aborted', 'AbortError')
    if (applied) await onApplied()
    if (!current() || signal.aborted || own !== generation.current) throw new DOMException('Aborted', 'AbortError')
    const previous = latestContext.current
    if (previous && (previous.billFingerprint !== data.billFingerprint || previous.currencyCode !== data.currencyCode ||
        previous.totalAmount !== data.totalAmount || previous.depositCreditAmount !== data.depositCreditAmount ||
        previous.paidAmount !== data.paidAmount || previous.remainingAmount !== data.remainingAmount)) {
      // Only editable confirmations expire; the original pending UUID/body remains owned by the operation hook.
      setDraft(value => ({ ...value, cashConfirmed: false, posConfirmed: false }))
    }
    latestContext.current = data
    setContext(data); setError(null); setLoading(false); return data
  }
  const operation = useManualPaymentOperation(scope, signal => load(signal, true), setLock, () => { setContext(null); onAccessLost() })
  const locked = operation.locked
  const paymentCheckRequired = operation.phase === 'unknown' && Boolean(operation.pending) && operation.message !== 'accessLost'
  useEffect(() => {
    onPaymentCheckRequiredChange?.(paymentCheckRequired)
  }, [onPaymentCheckRequiredChange, paymentCheckRequired])
  useEffect(() => () => onPaymentCheckRequiredChange?.(false), [onPaymentCheckRequiredChange])
  const lastId = useRef<string | null>(null)
  useEffect(() => {
    if (!operation.last || lastId.current === operation.last.requestId) return
    lastId.current = operation.last.requestId
    setDraft({ method: 'cash', cash: '', received: '', cashConfirmed: false, posConfirmed: false })
  }, [operation.last])
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; generation.current++; readController.current?.abort() } }, [])
  async function refresh() {
    readController.current?.abort(); const controller = new AbortController(); readController.current = controller
    const own = generation.current + 1
    setLoading(true); setError(null)
    try { await load(controller.signal) }
    catch (caught) {
      if (!current() || controller.signal.aborted || own !== generation.current) return
      if (caught instanceof ApiError && [401, 403].includes(caught.statusCode)) onAccessLost()
      setContext(null); setError(caught instanceof ApiError && [401, 403].includes(caught.statusCode) ? 'accessLost' : caught instanceof ApiError && caught.statusCode === 404 ? null : 'loadFailed')
    } finally { if (current() && !controller.signal.aborted && own === generation.current) setLoading(false) }
  }
  const initialized = useRef(false)
  useEffect(() => { if (!initialized.current || !locked) { initialized.current = true; void refresh() }; return () => readController.current?.abort() }, [revision])
  const visibleContext = error === 'accessLost' || operation.message === 'accessLost' ? null : context
  if (!context && !loading && !error && !locked) return null
  return <section className="payments-v2 payments-v2-panel" aria-label={text('physicalPayments')}>
    <header><h3><Wallet size={18} aria-hidden="true" />{text('physicalPayments')}</h3><button type="button" className="payments-v2-icon" disabled={loading || operation.busy} onClick={() => void (locked ? operation.check() : refresh())} aria-label={text('refresh')} title={text('refresh')}><RefreshCw size={17} aria-hidden="true" /></button></header>
    {loading && !context ? <p role="status">{text('loading')}</p> : null}
    {error ? <p role="alert" className="payments-v2-error">{text(error)}</p> : null}
    {operation.message ? <div className="payments-v2-operation" role={operation.message === 'saved' ? 'status' : 'alert'} aria-busy={operation.busy}><p>{operation.message === 'saved' ? <CheckCircle2 size={17} aria-hidden="true" /> : null}{text(operation.message)}{operation.last && operation.message === 'saved' ? ` ${amount(operation.last.recordedAmount)}` : ''}</p>{operation.last?.cashReceivedAmount && operation.message === 'saved' ? <dl className="payments-v2-receipt-tender"><div><dt>{text('cashReceived')}</dt><dd>{amount(operation.last.cashReceivedAmount)}</dd></div><div><dt>{text('change')}</dt><dd>{amount(operation.last.changeAmount)}</dd></div></dl> : null}</div> : null}
    {locked ? <div className="payments-v2-recovery"><button type="button" className="payments-v2-secondary" disabled={operation.busy} onClick={() => void operation.check()}><RefreshCw size={16} aria-hidden="true" />{text(operation.busy ? 'checking' : 'checkResult')}</button>{operation.phase === 'retry' && operation.pending?.body ? <button type="button" className="payments-v2-secondary" onClick={() => void operation.retry()}>{text('retrySame')}</button> : null}{operation.phase === 'conflict' ? <button type="button" className="payments-v2-secondary" onClick={() => { setDraft({ ...draft, cashConfirmed: false, posConfirmed: false }); void operation.acceptLatest() }}>{text('acceptLatest')}</button> : null}</div> : null}
    {visibleContext ? <>
      {visibleContext.canRecord && !locked ? <PaymentEntryForm remaining={parsePaymentMoney(visibleContext.remainingAmount)!} currency={visibleContext.currencyCode} draft={draft} update={setDraft} disabled={loading || Boolean(error) || Boolean(blocked)} submit={values => {
        if (!visibleContext.canRecord || loading || blocked || !current()) return
        void operation.start(() => ({ requestId: crypto.randomUUID(), billFingerprint: visibleContext.billFingerprint, expectedRemainingAmount: visibleContext.remainingAmount, cashAmount: paymentMoneyText(values.cash), cardAmount: paymentMoneyText(values.card), cashReceivedAmount: values.cash > 0n && values.received !== null ? paymentMoneyText(values.received) : null, cashConfirmed: values.cash > 0n, cardConfirmed: values.card > 0n }))
      }} /> : null}
      {parsePaymentMoney(visibleContext.remainingAmount) === 0n ? <p className="payments-v2-paid"><CheckCircle2 size={17} aria-hidden="true" />{text('paid')}</p> : null}
      {visibleContext.payments.length ? <details className="payments-v2-history"><summary>{text('history')}</summary><ol>{visibleContext.payments.map(payment => <li key={payment.id}><div><strong>{text(payment.method)} · {amount(payment.amount)}</strong><time dateTime={payment.recordedAtUtc}>{formatReservationDateTime(payment.recordedAtUtc, timeZone)}</time></div><span>{text('recordedBy')} #{payment.recordedByUserId}</span>{payment.cashReceivedAmount ? <span>{text('cashReceived')}: {amount(payment.cashReceivedAmount)} · {text('change')}: {amount(payment.changeAmount)}</span> : null}</li>)}</ol></details> : null}
    </> : null}
  </section>
}
