import { useId, useState, type CSSProperties } from 'react'
import { monthlyReportScale } from './monthlyReportScale'
import { salesReportKinds } from './reportKinds'
import type { FinanceReportExtrasProps } from './types/FinanceReportExtrasProps'
import './finance-report-months.css'

export function FinanceReportMonths({ data, locale, t, formatters }: FinanceReportExtrasProps) {
  const headingId = useId()
  const [selectedMonth, setSelectedMonth] = useState<number>()
  if (!data.months?.length) return null

  const rows = data.months
  const commission = data.kind === 'waiter-commission'
  const corrections = data.kind === 'sales-corrections'
  const quantityLabel = t(commission ? 'paymentsReports.metric.commissionOrders' : corrections ? 'paymentsReports.metric.saleCorrectionCount' : 'paymentsReports.quantity')
  const amountFormatter = commission ? formatters.commissionMoney : formatters.money
  const amountLabel = t(commission ? 'paymentsReports.metric.knownCommissionAmount' : corrections ? 'paymentsReports.metric.salesAdjustment'
    : salesReportKinds.includes(data.kind) || data.kind === 'product-sales' ? 'paymentsReports.salesAmount' : 'paymentsReports.cost')
  const incompleteLabel = t('paymentsReports.incomplete')
  const monthName = (month: number) => t(`reportMonths.name.${month}`)
  const active = rows.find(row => row.month === selectedMonth)
    ?? rows.findLast(row => row.amount !== null && row.amount !== 0)
    ?? rows.findLast(row => row.amount !== null)
    ?? rows.findLast(row => row.coverage !== 'outside-window') ?? rows[0]
  const scale = monthlyReportScale(rows.map(row => row.amount))
  const largeScale = scale.ticks.some(tick => Math.abs(tick) >= 1_000_000)
  const tickFormatter = new Intl.NumberFormat(locale, largeScale ? { notation: 'compact', maximumFractionDigits: 2 } : { maximumFractionDigits: 6 })
  const year = /^\d{4}-/.test(data.from) ? data.from.slice(0, 4) : undefined
  const states = ['positive', 'negative', 'zero', 'missing', 'outside'] as const
  const stateLabel = (state: typeof states[number]) => state === 'missing' ? incompleteLabel : t(`reportMonths.${state}`)
  const activeAmount = active.coverage === 'outside-window' ? stateLabel('outside') : active.amount === null ? incompleteLabel : amountFormatter.format(active.amount)
  const activeQuantity = data.kind !== 'purchases' && active.quantity !== null ? formatters.preciseNumber.format(active.quantity) : undefined
  const selectedDetails = () => <dl className="finance-months-reading" aria-live="polite">
    <div><dt>{t('paymentsReports.month')}</dt><dd data-month-detail="name">{monthName(active.month)}</dd></div>
    <div><dt>{amountLabel}</dt><dd>
      <span data-month-detail="amount" data-negative={active.amount !== null && active.amount < 0 || undefined}>{activeAmount}</span>
      {active.incomplete && active.amount !== null ? <small>{incompleteLabel}</small> : null}
      {active.coverage === 'partial' ? <small>{t('reportMonths.partial')}</small> : null}
    </dd>
    </div>
    {activeQuantity !== undefined ? <div><dt>{quantityLabel}</dt><dd data-month-detail="quantity">{activeQuantity}</dd></div> : null}
  </dl>

  return <section className="payments-v2-months finance-months" aria-labelledby={headingId}>
    <header className="finance-months-heading"><h3 id={headingId}>{t('paymentsReports.monthly')}</h3>{year ? <time dateTime={year}>{year}</time> : null}</header>
    <div className="finance-months-desktop-detail">{selectedDetails()}</div>
    <p className="finance-months-measure">{amountLabel} (₼)</p>
    <div className="finance-months-quarters" style={{ '--zero': `${scale.zero}%` } as CSSProperties}>
      <div className="finance-months-highlight" aria-hidden="true" style={{ '--selected-index': active.month - 1 } as CSSProperties} />
      {[1, 2, 3, 4].map(quarter => {
        const first = (quarter - 1) * 3 + 1
        const containsSelection = active.month >= first && active.month < first + 3
        const label = t(`reportMonths.quarter.${quarter}`)
        return <div key={quarter} className="finance-months-quarter" data-active={containsSelection || undefined} role="group" aria-label={label}>
          <div className="finance-months-quarter-label" aria-hidden="true">{label}</div>
          <div className="finance-months-plot">
            <div className="finance-months-grid" aria-hidden="true">{scale.ticks.map(tick => <span key={tick} data-zero={tick === 0 || undefined}
              style={{ '--tick': `${scale.position(tick)}%` } as CSSProperties}><i>{tickFormatter.format(tick)}</i></span>)}</div>
            {rows.filter(row => row.month >= first && row.month < first + 3).map(row => {
              const name = monthName(row.month)
              const state = row.coverage === 'outside-window' ? 'outside' : row.amount === null ? 'missing' : row.amount === 0 ? 'zero' : row.amount < 0 ? 'negative' : 'positive'
              const point = row.amount === null ? scale.zero : scale.position(row.amount)
              const amount = row.amount === null ? incompleteLabel : amountFormatter.format(row.amount)
              const quantity = data.kind !== 'purchases' && row.quantity !== null ? `${quantityLabel}: ${formatters.preciseNumber.format(row.quantity)}` : null
              const accessibleLabel = state === 'outside' ? [name, stateLabel(state)].join(', ') : [name, `${amountLabel}: ${amount}`, state === 'missing' ? null : stateLabel(state),
                row.incomplete && state !== 'missing' ? incompleteLabel : null, row.coverage === 'partial' ? t('reportMonths.partial') : null, quantity].filter(Boolean).join(', ')
              return <button key={row.month} type="button" className="finance-months-month" data-month={row.month} data-state={state}
                aria-label={accessibleLabel} aria-pressed={row.month === active.month} onClick={() => setSelectedMonth(row.month)}
                style={{ '--point': `${point}%`, '--stem-start': `${Math.min(scale.zero, point)}%`, '--stem-size': `${Math.abs(scale.zero - point)}%`,
                  '--delay': `${(row.month - 1) * 24}ms` } as CSSProperties}>
                <span className="finance-months-mark-area" aria-hidden="true">
                  {state === 'positive' || state === 'negative' ? <span className="finance-months-stem" /> : null}
                  {state !== 'outside' ? <span className="finance-months-point" /> : null}
                </span>
                <span className="finance-months-name">{name}</span>
              </button>
            })}
          </div>
          {containsSelection ? <div className="finance-months-quarter-detail">{selectedDetails()}</div> : null}
        </div>
      })}
    </div>
    <ul className="finance-months-legend">{states.filter(state => state !== 'outside' || rows.some(row => row.coverage === 'outside-window')).map(state => <li key={state}><span className="finance-months-key" data-state={state} aria-hidden="true" />{stateLabel(state)}</li>)}</ul>
  </section>
}
