import type { FinanceReportFiltersProps } from './types/FinanceReportFiltersProps'
import { reportPaymentMethodLabel } from './reportRecordedActors'

export function FinanceReportFilters({ value, options, onChange, t, waiterOnly = false }: FinanceReportFiltersProps) {
  const actors = (key: 'salesWaiterId' | 'paymentRecorderId', rows: Array<{ id: number; name: string | null }> | undefined) => <label>{t(`paymentsReports.${key}`)}
    <select value={value[key] ?? ''} disabled={!options} onChange={event => onChange({ ...value, [key]: event.target.value ? Number(event.target.value) : undefined })}>
      <option value="">{t('paymentsReports.all')}</option>
      {value[key] && !rows?.some(row => row.id === value[key]) ? <option value={value[key]}>#{value[key]}</option> : null}
      {rows?.map(row => <option value={row.id} key={row.id}>{row.name ? `${row.name} (#${row.id})` : `#${row.id}`}</option>)}
    </select>
  </label>
  return <div className="payments-v2-report-filters">
    {!waiterOnly ? <label>{t('paymentsReports.method')}<select value={value.paymentMethodId ?? ''} disabled={!options} onChange={event => onChange({ ...value, paymentMethodId: event.target.value ? Number(event.target.value) : undefined })}>
      <option value="">{t('paymentsReports.all')}</option>
      {value.paymentMethodId && !options?.paymentMethodIds.includes(value.paymentMethodId)
        ? <option value={value.paymentMethodId}>{reportPaymentMethodLabel(value.paymentMethodId, t)}</option> : null}
      {options?.paymentMethodIds.map(id => <option key={id} value={id}>{reportPaymentMethodLabel(id, t)}</option>)}
    </select></label> : null}
    {actors('salesWaiterId', options?.salesWaiters)}
    {!waiterOnly ? actors('paymentRecorderId', options?.paymentRecorders) : null}
  </div>
}
