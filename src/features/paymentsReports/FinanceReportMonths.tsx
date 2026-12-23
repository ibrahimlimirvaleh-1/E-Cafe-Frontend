import type { FinanceReportExtrasProps } from './types/FinanceReportExtrasProps'

export function FinanceReportMonths({ data, locale, t, formatters }: FinanceReportExtrasProps) {
  if (!data.months) return null
  const amountLabel = t(['sales', 'product-sales'].includes(data.kind) ? 'paymentsReports.salesAmount' : 'paymentsReports.cost')
  return <section className="payments-v2-months" aria-label={t('paymentsReports.monthly')}>
    <h3>{t('paymentsReports.monthly')}</h3>
    <div className="role-dashboard-report-table-scroll"><table>
      <thead><tr><th scope="col">{t('paymentsReports.month')}</th>{data.kind !== 'purchases' ? <th scope="col">{t('paymentsReports.quantity')}</th> : null}<th scope="col">{amountLabel}</th></tr></thead>
      <tbody>{data.months.map(row => <tr key={row.month}>
        <th scope="row">{new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, row.month - 1, 1)))}</th>
        {data.kind !== 'purchases' ? <td data-label={t('paymentsReports.quantity')}>{row.quantity === null ? t('paymentsReports.incomplete') : formatters.number.format(row.quantity)}</td> : null}
        <td data-label={amountLabel}>{row.amount === null ? t('paymentsReports.incomplete') : formatters.money.format(row.amount)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
