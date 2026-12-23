import { Banknote, CreditCard, Split, Wallet } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { formatPaymentMoney, paymentEntryAmounts, paymentMoneyText } from './paymentMoney'
import type { PaymentEntryFormProps } from './types/PaymentEntryFormProps'
import type { PaymentEntryMethod } from './types/PaymentEntryMethod'
import './payments-reports.css'

export function PaymentEntryForm({ remaining, currency, draft, update, disabled, submit }: PaymentEntryFormProps) {
  const { t, i18n } = useTranslation(), id = useId()
  const text = (key: string, values?: Record<string, unknown>) => t('ui.paymentsReports.' + key, values)
  const amount = (value: bigint) => formatPaymentMoney(value, i18n.resolvedLanguage || i18n.language, currency)
  const values = paymentEntryAmounts(remaining, draft)
  const methods: { key: PaymentEntryMethod; icon: typeof Banknote }[] = [{ key: 'cash', icon: Banknote }, { key: 'card', icon: CreditCard }, { key: 'split', icon: Split }]
  return <form className="payments-v2-entry" noValidate onSubmit={event => { event.preventDefault(); if (!disabled && values.valid) submit(values) }}>
    <fieldset className="payments-v2-method" disabled={disabled}><legend>{text('method')}</legend><div className="payments-v2-method-options">{methods.map(({ key, icon: Icon }) => <label key={key}><input type="radio" name={`${id}-method`} checked={draft.method === key} onChange={() => update({ ...draft, method: key, cashConfirmed: false, posConfirmed: false })} /><Icon size={16} aria-hidden="true" /><span>{text(key)}</span></label>)}</div></fieldset>
    {draft.method === 'split' ? <div className="payments-v2-fields"><label htmlFor={`${id}-cash`}>{text('cashPortion')}<input id={`${id}-cash`} inputMode="decimal" value={draft.cash} disabled={disabled} aria-invalid={values.cashError} aria-describedby={values.cashError ? `${id}-cash-error` : undefined} onChange={event => update({ ...draft, cash: event.target.value, cashConfirmed: false, posConfirmed: false })} /></label><div className="payments-v2-value"><span>{text('cardPortion')}</span><output>{values.plannedCard === null ? '\u2014' : amount(values.plannedCard)}</output></div></div> : null}
    {values.cashError ? <p className="payments-v2-error" id={`${id}-cash-error`} role="alert">{text('invalidCash')}</p> : null}
    {draft.method !== 'card' && values.plannedCash !== 0n ? <><div className="payments-v2-fields"><label htmlFor={`${id}-received`}>{text('cashReceived')}<input id={`${id}-received`} inputMode="decimal" value={draft.received} disabled={disabled} aria-invalid={values.receivedError} aria-describedby={values.receivedError ? `${id}-received-error` : undefined} onChange={event => update({ ...draft, received: event.target.value, cashConfirmed: false })} /></label><div className="payments-v2-value payments-v2-change"><span>{text('change')}</span><output aria-live="polite">{values.change === null ? '\u2014' : amount(values.change)}</output></div></div>
      <div className="payments-v2-tender"><button type="button" disabled={disabled || values.plannedCash === null} onClick={() => update({ ...draft, received: paymentMoneyText(values.plannedCash!), cashConfirmed: false })}>{text('exact')}</button>{currency === 'AZN' ? [2000n, 5000n, 10000n].map(value => <button type="button" key={value.toString()} disabled={disabled} onClick={() => update({ ...draft, received: paymentMoneyText(value), cashConfirmed: false })}>{amount(value)}</button>) : null}</div>
      {values.receivedError ? <p className="payments-v2-error" id={`${id}-received-error`} role="alert">{text(values.received !== null && values.received < values.cash ? 'receivedTooLow' : 'invalidAmount')}</p> : null}
      <label className="payments-v2-confirm"><input type="checkbox" disabled={disabled} checked={draft.cashConfirmed} onChange={event => update({ ...draft, cashConfirmed: event.target.checked })} /><span>{text('cashConfirmed')}</span></label></> : null}
    {values.plannedCard !== null && values.plannedCard > 0n ? <label className="payments-v2-confirm"><input type="checkbox" disabled={disabled} checked={draft.posConfirmed} onChange={event => update({ ...draft, posConfirmed: event.target.checked })} /><span>{text('posConfirmed')}</span></label> : null}
    <button type="submit" className="payments-v2-primary" disabled={disabled || !values.valid}><Wallet size={17} aria-hidden="true" />{text('recordAmount', { amount: amount(values.recorded) })}</button>
  </form>
}
