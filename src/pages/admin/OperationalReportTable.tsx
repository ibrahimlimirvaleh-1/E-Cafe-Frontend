import type { DashboardReportDetail } from '../../shared/api/dashboardApi'
import { formatDashboardMoment, type DashboardFormatters, type DashboardTranslate } from './dashboardFormatting'
import type { ReportRowAction } from '../../features/paymentsReports/types/ReportRowAction'
import { parseRecordedReportIds, reportPaymentMethodLabel } from '../../features/paymentsReports/reportRecordedActors'
import type { DashboardFinanceFilterOptions } from '../../shared/api/types/DashboardFinanceFilterOptions'

type Props = {
  detail: DashboardReportDetail
  timeZone: string
  locale: string
  formatters: DashboardFormatters
  t: DashboardTranslate
  finance?: boolean
  rowAction?: ReportRowAction
  actors?: DashboardFinanceFilterOptions | null
}

const productCostColumns = new Set(['ingredientCost', 'grossProfit', 'averageIngredientCost'])

function cellValue(
  cell: DashboardReportDetail['rows'][number]['cells'][number] | undefined,
  format: DashboardReportDetail['columns'][number]['format'],
  { timeZone, locale, formatters, t }: Props,
) {
  if (!cell) return '—'
  if (format === 'datetime') return cell.utc ? formatDashboardMoment(cell.utc, locale, timeZone) : '—'
  if (format === 'code') return cell.text ? t(`operationalReports.value.${cell.text}`, { defaultValue: cell.text }) : '—'
  if (format === 'text') return cell.text || '—'
  if (cell.number === null) return '—'
  if (format === 'currency') return formatters.money.format(cell.number)
  if (format === 'minutes') return `${formatters.preciseNumber.format(cell.number)} ${t('operationalReports.unit.minutes')}`
  if (format === 'percent') return `${formatters.preciseNumber.format(cell.number)}%`
  return formatters.preciseNumber.format(cell.number)
}

function reportCell(column: DashboardReportDetail['columns'][number], cell: DashboardReportDetail['rows'][number]['cells'][number] | undefined, props: Props) {
  if (!props.finance || !cell) return cellValue(cell, column.format, props)
  switch (column.key) {
    case 'commissionRate':
      return cellValue(cell, 'percent', props)
    case 'feeAmount':
    case 'commissionAdjustment':
      return cell.number === null ? cellValue(cell, column.format, props) : props.formatters.commissionMoney.format(cell.number)
    case 'paymentMethodIds':
    case 'paymentRecorderIds': {
      const ids = parseRecordedReportIds(cell.text)
      if (!ids) return props.t('paymentsReports.incomplete')
      const label = column.key === 'paymentMethodIds'
        ? (id: number) => reportPaymentMethodLabel(id, props.t)
        : (id: number) => props.actors?.paymentRecorders.find(actor => actor.id === id)?.name || `#${id}`
      return ids.map(label).join(', ') || '\u2014'
    }
    default:
      return cellValue(cell, column.format, props)
  }
}

export function OperationalReportTable(props: Props) {
  const { detail, t } = props
  const soldIndex = detail.columns.findIndex(({ key }) => key === 'sold')
  const hasProductCosts = soldIndex >= 0 && detail.columns.some(({ key }) => key === 'ingredientCost')
  const label = (key: string) => t(`${props.finance ? 'paymentsReports' : 'operationalReports'}.column.${hasProductCosts && key === 'deliveredAmount' ? 'servedSalesAmount' : key}`, { defaultValue: key })
  return <div className="role-dashboard-report-table-scroll"><table>
    <thead><tr>{detail.columns.map((column) => <th key={column.key} scope="col"
      className={['number', 'currency', 'minutes', 'percent'].includes(column.format) ? 'is-numeric' : undefined}>
      {label(column.key)}
    </th>)}{props.rowAction ? <th scope="col">{props.rowAction.label}</th> : null}</tr></thead>
    <tbody>{detail.rows.map((row) => <tr key={row.id}>
      {detail.columns.map((column, index) => <td key={column.key} data-label={label(column.key)}
        className={['number', 'currency', 'minutes', 'percent'].includes(column.format) ? 'is-numeric' : undefined}>
        {props.finance && row.cells[index]?.number === null && ['ingredientCost', 'grossProfit', 'grossMargin', 'feeAmount', 'purchaseUnitPrice', 'purchaseAmount', 'producedQuantity', 'productionUnitCost', 'productionCost'].includes(column.key)
          ? <span className="role-dashboard-report-cost-unknown">{t('paymentsReports.incomplete')}</span>
          : hasProductCosts && productCostColumns.has(column.key)
          && (row.cells[soldIndex]?.number ?? 0) > 0 && row.cells[index]?.number == null
          ? <span className="role-dashboard-report-cost-unknown">{t('operationalReports.productCostUnknown')}</span>
          : reportCell(column, row.cells[index], props)}
      </td>)}
      {props.rowAction ? <td data-label={props.rowAction.label}>{props.rowAction.available(row) ? <button className="report-detail-trigger" type="button" onClick={() => props.rowAction?.open(row)}>{props.rowAction.label}</button> : '\u2014'}</td> : null}
    </tr>)}</tbody>
  </table></div>
}
