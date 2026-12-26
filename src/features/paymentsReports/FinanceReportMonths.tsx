import type { FinanceReportExtrasProps } from './types/FinanceReportExtrasProps'

export function FinanceReportMonths({ data, locale, t, formatters }: FinanceReportExtrasProps) {
  if (!data.months) return null
  const commission = data.kind === 'waiter-commission'
  const corrections = data.kind === 'sales-corrections'
  const quantityLabel = t(commission ? 'paymentsReports.metric.commissionOrders' : corrections ? 'paymentsReports.metric.saleCorrectionCount' : 'paymentsReports.quantity')
  const amountFormatter = commission ? formatters.commissionMoney : formatters.money
  const amountLabel = t(commission ? 'paymentsReports.metric.knownCommissionAmount' : corrections ? 'paymentsReports.metric.salesAdjustment' : ['sales', 'product-sales', 'account-sales', 'product-profit', 'waiter-sales'].includes(data.kind) ? 'paymentsReports.salesAmount' : 'paymentsReports.cost')
  return <section className="payments-v2-months" aria-label={t('paymentsReports.monthly')}>
    <h3>{t('paymentsReports.monthly')}</h3>
    <div className="role-dashboard-report-table-scroll"><table>
      <thead><tr><th scope="col">{t('paymentsReports.month')}</th>{data.kind !== 'purchases' ? <th scope="col">{quantityLabel}</th> : null}<th scope="col">{amountLabel}</th></tr></thead>
      <tbody>{data.months.map(row => <tr key={row.month}>
        <th scope="row">{new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, row.month - 1, 1)))}</th>
        {data.kind !== 'purchases' ? <td data-label={quantityLabel}>{row.quantity === null ? t('paymentsReports.incomplete') : formatters.number.format(row.quantity)}</td> : null}
        <td data-label={amountLabel}>{row.amount === null ? t('paymentsReports.incomplete') : amountFormatter.format(row.amount)}</td>
      </tr>)}</tbody>
    </table></div>
  </section>
}
