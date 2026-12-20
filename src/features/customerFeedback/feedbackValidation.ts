export const positive = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
export const nonnegative = (value: unknown): value is number => value === 0 || positive(value)
export const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0
export const date = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value))
export const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid feedback object')
  return value as Record<string, unknown>
}
export function requireFeedback(condition: unknown): asserts condition {
  if (!condition) throw Error('Invalid feedback contract')
}
