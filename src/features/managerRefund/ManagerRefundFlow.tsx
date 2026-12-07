import type { ManagerRefundFlowProps } from './types/ManagerRefundFlowProps'
import {
  ArrowLeft,
  ArrowRight,
  CircleCheck,
  CircleHelp,
  CircleX,
  Clock3,
  CornerUpLeft,
  FlaskConical,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { i18n, getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import {
  managerRefundCanCheck,
  managerRefundDraftValid,
  managerRefundQuantityError,
  type ManagerRefundStatus,
  type ManagerRefundSummary,
} from './managerRefundView'
import './manager-refund.css'

const t = (key: string, values?: Record<string, string | number>) => i18n.t('ui.managerRefund.' + key, values)
function amount(cents: number, currency: string) {
  return new Intl.NumberFormat(getIntlLocale(getCurrentLanguage()), {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(cents / 100)
}
function PaymentSummary({
  summary,
  amountCents,
}: {
  summary: ManagerRefundSummary
  amountCents: number | null
}) {
  return (
    <aside className="manager-refund-summary">
      <h2>
        <ReceiptText size={18} />
        {t('originalPayment')}
      </h2>
      <dl>
        {[
          ['paymentId', '#' + summary.paymentId],
          ['paid', amount(summary.paidCents, summary.currency)],
          ['completedRefunds', amount(summary.refundedCents, summary.currency)],
          ['reserved', amount(summary.reservedCents, summary.currency)],
          ['available', amount(summary.availableCents, summary.currency)],
          ['net', amount(summary.netCents, summary.currency)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{t(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="manager-refund-amount">
        <span>{t('requestAmount')}</span>
        <strong>{amountCents === null ? '—' : amount(amountCents, summary.currency)}</strong>
      </div>
      <div className="manager-refund-destination">
        <h3>
          <CornerUpLeft size={16} />
          {t('destination')}
        </h3>
        <p>{t('originalPayment')}</p>
        <small>{t(summary.isTest ? 'testDestination' : 'samePaymentDestination')}</small>
      </div>
    </aside>
  )
}
export function ManagerRefundFlow(props: ManagerRefundFlowProps) {
  useTranslation()
  const { stage, summary, lines, draft, limits, review, result, busy, error } = props
  const heading = useRef<HTMLHeadingElement>(null)
  const [simulationStatus, setSimulationStatus] = useState<ManagerRefundStatus>('succeeded')
  useEffect(() => {
    heading.current?.focus()
  }, [stage, result?.id])
  const displaySummary =
    stage === 'result' && result ? result.summary : stage === 'review' && review ? review.summary : summary
  const amountCents =
    stage === 'result'
      ? (result?.amountCents ?? null)
      : stage === 'review'
        ? (review?.amountCents ?? null)
        : null
  return (
    <div
      className="manager-refund-flow"
      onKeyDown={event => {
        if (event.key === 'Escape' && stage === 'review' && !busy) {
          event.preventDefault()
          props.onEdit()
        }
      }}
    >
      <button type="button" className="manager-refund-back" disabled={busy} onClick={props.onBack}>
        <ArrowLeft size={16} />
        {t('backToOrder', { id: props.orderId })}
      </button>
      <header className="manager-refund-heading">
        <h1 ref={heading} tabIndex={-1}>
          {t(stage === 'review' ? 'reviewTitle' : stage === 'result' ? 'resultTitle' : 'title')}
        </h1>
        <Badge>
          <ShieldCheck size={14} />
          {t('managerAction')}
        </Badge>
      </header>
      {displaySummary.isTest ? (
        <div className="manager-refund-test" role="note">
          <FlaskConical size={18} />
          <div>
            <strong>{t('testMode')}</strong>
            <span>{t('noRealMoney')}</span>
          </div>
        </div>
      ) : null}
      <ol className="manager-refund-steps" aria-label={t('steps')}>
        {['select', 'review', 'result'].map((step, index) => (
          <li key={step} aria-current={stage === step ? 'step' : undefined}>
            <span>{index + 1}</span>
            {t('step.' + step)}
          </li>
        ))}
      </ol>
      {error ? (
        <StatusMessage tone="danger" dismissible={false} autoHideMs={false}>
          {error}
        </StatusMessage>
      ) : null}
      <div className="manager-refund-layout">
        <div className="manager-refund-main">
          {stage === 'select' ? <RefundSelection {...props} /> : null}
          {stage === 'review' && review ? <RefundReview {...props} review={review} /> : null}
          {stage === 'result' && result ? (
            <RefundResult
              {...props}
              result={result}
              simulationStatus={simulationStatus}
              onSimulationStatus={setSimulationStatus}
            />
          ) : null}
        </div>
        <PaymentSummary summary={displaySummary} amountCents={amountCents} />
      </div>
      <footer className="manager-refund-actions">
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={stage === 'review' ? props.onEdit : props.onBack}
        >
          {t(stage === 'review' ? 'edit' : 'backToOrderShort')}
        </Button>
        {stage === 'select' ? (
          <Button
            type="button"
            disabled={busy || !managerRefundDraftValid(lines, draft, limits) || summary.availableCents <= 0}
            onClick={props.onReview}
          >
            {t(busy ? 'waiting' : 'reviewAction')}
            <ArrowRight size={16} />
          </Button>
        ) : null}
        {stage === 'review' && review ? (
          <Button type="button" disabled={busy || !props.consent} onClick={props.onSubmit}>
            {t(busy ? 'waiting' : review.summary.isTest ? 'submitTest' : 'submit')}
          </Button>
        ) : null}
        {stage === 'result' && result && managerRefundCanCheck(result.status) && props.canCheck ? (
          <Button type="button" disabled={busy} onClick={props.onCheck}>
            <RefreshCw size={16} />
            {t(busy ? 'waiting' : 'checkStatus')}
          </Button>
        ) : null}
        {stage === 'result' && props.canRetry ? (
          <Button type="button" disabled={busy} onClick={props.onRetry}>
            {t('retrySameRequest')}
          </Button>
        ) : null}
      </footer>
    </div>
  )
}

function RefundSelection(
  props: Pick<ManagerRefundFlowProps, 'lines' | 'draft' | 'limits' | 'busy' | 'summary' | 'onDraft'>,
) {
  const { lines, draft, limits, busy, summary } = props
  const errorPrefix = useId()
  const selectedCount = Object.values(draft.quantities).reduce(
    (sum, raw) =>
      sum + (!managerRefundQuantityError(raw, Number.MAX_SAFE_INTEGER) ? Number(raw) : 0),
    0,
  )
  return (
    <>
      <section className="manager-refund-section">
        <header>
          <h2>{t('products')}</h2>
          <span>{t('selectedCount', { count: selectedCount })}</span>
        </header>
        <fieldset disabled={busy}>
          <legend className="visually-hidden">{t('products')}</legend>
          {lines.map(line => {
            const checked = Object.hasOwn(draft.quantities, line.orderItemId)
            const quantityError =
              checked && line.availableQuantity > 0
                ? managerRefundQuantityError(draft.quantities[line.orderItemId], line.availableQuantity)
                : null
            const errorId = `${errorPrefix}-quantity-${line.orderItemId}`
            return (
              <div
                className={`manager-refund-product${checked ? ' is-selected' : ''}`}
                key={line.orderItemId}
              >
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={busy || line.availableQuantity === 0}
                    onChange={event => {
                      const quantities = { ...draft.quantities }
                      if (event.target.checked) quantities[line.orderItemId] = '1'
                      else delete quantities[line.orderItemId]
                      props.onDraft({ ...draft, quantities })
                    }}
                  />
                  <span>
                    <strong>{line.name}</strong>
                    <small>
                      {amount(line.paidUnitAmount * 100, summary.currency)} ·{' '}
                      {t('paidQuantity', { count: line.paidQuantity })}
                    </small>
                    <small>{t('refundedQuantity', { count: line.refundedQuantity })}</small>
                  </span>
                </label>
                <label className="manager-refund-quantity">
                  <span>{t('quantityLimit', { count: line.availableQuantity })}</span>
                  <input
                    type="number"
                    min={1}
                    max={line.availableQuantity}
                    step={1}
                    inputMode="numeric"
                    value={checked ? draft.quantities[line.orderItemId] : ''}
                    disabled={!checked || busy || line.availableQuantity === 0}
                    aria-label={t('quantityFor', { name: line.name })}
                    aria-invalid={quantityError ? true : undefined}
                    aria-describedby={quantityError ? errorId : undefined}
                    onChange={event =>
                      props.onDraft({
                        ...draft,
                        quantities: { ...draft.quantities, [line.orderItemId]: event.target.value },
                      })
                    }
                  />
                </label>
                <span
                  id={errorId}
                  className="manager-refund-quantity-error"
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                >
                  {quantityError ? t(quantityError, { count: line.availableQuantity }) : null}
                </span>
              </div>
            )
          })}
        </fieldset>
      </section>
      <section className="manager-refund-section manager-refund-fields">
        <h2>{t('reasonTitle')}</h2>
        <label>
          <span>{t('reason')}</span>
          <textarea
            value={draft.reason}
            rows={2}
            required
            minLength={limits.reasonMin}
            maxLength={limits.reasonMax}
            disabled={busy}
            onChange={event => props.onDraft({ ...draft, reason: event.target.value })}
          />
        </label>
        <label>
          <span>{t('managerNote')}</span>
          <textarea
            value={draft.note}
            rows={3}
            required
            minLength={limits.noteMin}
            maxLength={limits.noteMax}
            disabled={busy}
            onChange={event => props.onDraft({ ...draft, note: event.target.value })}
          />
        </label>
        <small className="manager-refund-text-limit">
          {draft.note.length}/{limits.noteMax}
        </small>
      </section>
    </>
  )
}

function RefundReview(
  props: Pick<ManagerRefundFlowProps, 'consent' | 'busy' | 'onConsent'> & {
    review: NonNullable<ManagerRefundFlowProps['review']>
  },
) {
  const { review, busy } = props
  return (
    <section className="manager-refund-section">
      <h2>{t('selectedProducts')}</h2>
      {review.items.map(item => (
        <div className="manager-refund-review-line" key={item.orderItemId}>
          <span>
            <strong>{item.name}</strong>
            <small>× {item.quantity}</small>
          </span>
          <strong>{amount(item.amountCents, review.summary.currency)}</strong>
        </div>
      ))}
      <dl className="manager-refund-review-meta">
        <div>
          <dt>{t('reason')}</dt>
          <dd>{review.reasonName}</dd>
        </div>
        <div>
          <dt>{t('managerNote')}</dt>
          <dd>{review.note}</dd>
        </div>
        <div>
          <dt>{t('manager')}</dt>
          <dd>{review.managerName}</dd>
        </div>
      </dl>
      <label className="manager-refund-consent">
        <input
          type="checkbox"
          checked={props.consent}
          disabled={busy}
          onChange={event => props.onConsent(event.target.checked)}
        />
        <span>{t('consent', { amount: amount(review.amountCents, review.summary.currency) })}</span>
      </label>
    </section>
  )
}

function RefundResult(
  props: Pick<ManagerRefundFlowProps, 'busy' | 'timeZone' | 'onSimulate'> & {
    result: NonNullable<ManagerRefundFlowProps['result']>
    simulationStatus: ManagerRefundStatus
    onSimulationStatus: (status: ManagerRefundStatus) => void
  },
) {
  const { result, busy, simulationStatus } = props
  const outcomeIcon =
    result?.status === 'succeeded' ? (
      <CircleCheck size={24} />
    ) : result?.status === 'failed' ? (
      <CircleX size={24} />
    ) : result?.status === 'pending' ? (
      <Clock3 size={24} />
    ) : (
      <CircleHelp size={24} />
    )
  return (
    <section className="manager-refund-section manager-refund-result" aria-live="polite">
      <header data-outcome={result.status}>
        {outcomeIcon}
        <h2>{t('outcome.' + result.status)}</h2>
      </header>
      <p>
        {t(
          result.status === 'succeeded'
            ? result.summary.isTest
              ? 'testSucceeded'
              : 'succeededHint'
            : 'hint.' + result.status,
        )}
      </p>
      <dl>
        <div>
          <dt>{t(result.id === null ? 'requestId' : 'operationId')}</dt>
          <dd>{result.id === null ? result.requestId : '#' + result.id}</dd>
        </div>
        <div>
          <dt>{t('createdAt')}</dt>
          <dd>
            {result.createdAt
              ? formatReservationDateTime(result.createdAt, props.timeZone) +
                (props.timeZone === 'UTC' ? ' UTC' : '')
              : '—'}
          </dd>
        </div>
        <div>
          <dt>{t('products')}</dt>
          <dd>
            {result.items.map(item => (
              <span key={item.orderItemId}>
                {item.name} × {item.quantity}
              </span>
            ))}
          </dd>
        </div>
        <div>
          <dt>{t('manager')}</dt>
          <dd>{result.managerName}</dd>
        </div>
        <div>
          <dt>{t('reason')}</dt>
          <dd>{result.reason || '—'}</dd>
        </div>
        <div>
          <dt>{t('managerNote')}</dt>
          <dd>{result.note || '—'}</dd>
        </div>
      </dl>
      {props.onSimulate && result.summary.isTest && managerRefundCanCheck(result.status) ? (
        <div className="manager-refund-simulation">
          <label>
            <span>{t('simulationStatus')}</span>
            <select
              value={simulationStatus}
              disabled={busy}
              onChange={event => props.onSimulationStatus(event.target.value as ManagerRefundStatus)}
            >
              {(['pending', 'unknown', 'succeeded', 'failed'] as const).map(status => (
                <option key={status} value={status}>
                  {t('outcome.' + status)}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => props.onSimulate?.(simulationStatus)}
          >
            <FlaskConical size={16} />
            {t('simulate')}
          </Button>
        </div>
      ) : null}
    </section>
  )
}

export type { ManagerRefundFlowProps } from './types/ManagerRefundFlowProps'
