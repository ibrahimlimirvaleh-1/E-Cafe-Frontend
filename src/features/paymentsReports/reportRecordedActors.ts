import type { DashboardTranslate } from '../../pages/admin/dashboardFormatting'

// Wire codes from the finance report API; the server still decides which filters to offer.
const reportPaymentMethodKeys: Readonly<Partial<Record<number, string>>> = {
  4001: 'paymentsReports.method4001',
  4002: 'paymentsReports.method4002',
  4003: 'paymentsReports.method4003',
  4004: 'paymentsReports.method4004',
}

export function isReportPaymentMethodId(value: unknown): value is number {
  return typeof value === 'number' && Object.hasOwn(reportPaymentMethodKeys, value)
}

export function parseRecordedReportIds(value: string | null): number[] | null {
  if (value === null || value === '') return []
  if (!/^[1-9]\d*(?:;[1-9]\d*)*$/.test(value)) return null
  const values = value.split(';').map(Number)
  if (values.some(id => !Number.isSafeInteger(id) || id > 2147483647) || values.some((id, index) => index > 0 && values[index - 1] >= id)) return null
  return values
}
export function reportPaymentMethodLabel(id: number, t: DashboardTranslate) {
  const key = reportPaymentMethodKeys[id]
  return key ? t(key, { defaultValue: `#${id}` }) : `#${id}`
}

