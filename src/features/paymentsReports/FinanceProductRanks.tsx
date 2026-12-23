import type { FinanceReportExtrasProps } from './types/FinanceReportExtrasProps'

export function FinanceProductRanks({ data, t, formatters }: FinanceReportExtrasProps) {
  if (!data.productRanks || data.productView === 'never-sold') return null
  return <div className="payments-v2-ranks">{(['top', 'least'] as const).map(key => <section key={key} aria-label={t(`paymentsReports.${key}`)}>
    <h3>{t(`paymentsReports.${key}`)}</h3>
    {data.productRanks![key].length ? <div className="role-dashboard-report-table-scroll"><table>
      <thead><tr><th scope="col">{t('paymentsReports.column.product')}</th><th scope="col">{t('paymentsReports.quantity')}</th><th scope="col">{t('paymentsReports.salesAmount')}</th></tr></thead>
      <tbody>{data.productRanks![key].map(row => <tr key={row.itemId}><th scope="row">{row.name}</th><td data-label={t('paymentsReports.quantity')}>{formatters.number.format(row.quantity)}</td><td data-label={t('paymentsReports.salesAmount')}>{formatters.money.format(row.amount)}</td></tr>)}</tbody>
    </table></div> : <p>{t('dashboardReports.empty')}</p>}
  </section>)}</div>
}
