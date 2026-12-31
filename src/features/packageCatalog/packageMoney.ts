import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import type { ContractPricing } from './ContractPricing'

export const maxPriceEntry = 99_999_999.99

function isMoney(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && Number.isSafeInteger(Math.round(value * 100)) &&
    Math.round(value * 100) / 100 === value
}

export function isMonthlyPrice(value: unknown): value is number {
  return isMoney(value) && value > 0 && value <= maxPriceEntry
}

export function parsePriceEntry(value: string, allowZero: boolean): number | null | undefined {
  if (!value.trim()) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return undefined
  const amount = Number(value)
  return isMoney(amount) && amount <= maxPriceEntry && (allowZero || amount > 0) ? amount : undefined
}

export function parseContractPricing(value: unknown): ContractPricing | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { monthlyPrice, packageFee, panoramaCaptureFee, total } = value as Record<string, unknown>
  if (!isMonthlyPrice(monthlyPrice) || !isMoney(packageFee) || !isMoney(panoramaCaptureFee) ||
    panoramaCaptureFee > maxPriceEntry || !isMoney(total) || total <= 0 ||
    Math.round(packageFee * 100) + Math.round(panoramaCaptureFee * 100) !== Math.round(total * 100)) return undefined
  return { monthlyPrice, packageFee, panoramaCaptureFee, total }
}

export function formatPackageMoney(value: number) {
  return new Intl.NumberFormat(getIntlLocale(getCurrentLanguage()), { style: 'currency', currency: 'AZN' }).format(value)
}
