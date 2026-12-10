import { i18n } from '../../shared/i18n/i18n'

export const fail = (): never => { throw new Error(i18n.t('ui.arrivalOffer.invalidResponse')) }
export const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : fail()
export const offerId = (value: unknown): number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647 ? value : fail()
export const offerRevision = (value: unknown, zero = false): number => value === 0 && zero ? 0 : typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : fail()
export const text = (value: unknown): string => typeof value === 'string' ? value : fail()
export const nullableText = (value: unknown) => value === null ? null : text(value)
export const flag = (value: unknown): boolean => typeof value === 'boolean' ? value : fail()
// JSON money is a decimal with at most two places. Allow only binary floating-point representation noise.
export function money(value: unknown, signed = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || !signed && value < 0) return fail()
  const scaled = value * 100, rounded = Math.round(scaled)
  return Number.isSafeInteger(rounded) && Math.abs(scaled - rounded) <= Number.EPSILON * Math.max(1, Math.abs(scaled)) * 4 ? value : fail()
}
export const sameMoney = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100)
export const date = (value: unknown): string => typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/i.test(value) && Number.isFinite(Date.parse(value)) ? value : fail()
export const validOfferRequestId = (value: unknown): value is string => typeof value === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value) && !/^0+-0+-0+-0+-0+$/.test(value)
export const uuid = (value: unknown) => validOfferRequestId(value) ? value.toLowerCase() : fail()
export function list<T>(value: unknown, parse: (value: unknown) => T, key: (value: T) => number): T[] {
  if (!Array.isArray(value)) return fail()
  const result = value.map(parse)
  return new Set(result.map(key)).size === result.length ? result : fail()
}
