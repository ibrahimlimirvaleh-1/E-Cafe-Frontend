import { money as parseMoney, sameMoney } from '../arrivalOffer/arrivalOfferValues'
import { i18n } from '../../shared/i18n/i18n'
import type { SelectionLine } from './types/SelectionLine'
import type { SelectionSnapshot } from './types/SelectionSnapshot'
import type { SelectionReceipt } from './types/SelectionReceipt'
import type { SelectionWrite } from './types/SelectionWrite'
import type { SelectionHistoryEntry } from './types/SelectionHistoryEntry'

const invalid = (): never => { throw new Error(i18n.t('ui.reservationSelection.invalidResponse')) }
const object = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : invalid()
export const selectionId = (v: unknown): number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= 2147483647 ? v : invalid()
export const selectionRevision = (v: unknown): number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0 ? v : invalid()
const text = (v: unknown): string => typeof v === 'string' ? v : invalid()
const nullableText = (v: unknown): string | null => v === null ? null : text(v)
const flag = (v: unknown): boolean => typeof v === 'boolean' ? v : invalid()
// Share strict minor-unit validation while preserving this feature's localized failure.
const money = (value: unknown): number => { try { return parseMoney(value) } catch { return invalid() } }
const date = (v: unknown): string => typeof v === 'string' && /(Z|[+-]\d{2}:\d{2})$/i.test(v) && Number.isFinite(Date.parse(v)) ? v : invalid()
export const validSelectionRequestId = (v: unknown): v is string => typeof v === 'string' && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v) && !/^0+-0+-0+-0+-0+$/.test(v)
const requestId = (v: unknown): string => validSelectionRequestId(v) ? v.toLowerCase() : invalid()
function list<T>(v: unknown, parse: (v: unknown) => T, key: (v: T) => number): T[] {
  if (!Array.isArray(v)) return invalid()
  const items = v.map(parse)
  return new Set(items.map(key)).size === items.length ? items : invalid()
}
function line(v: unknown): SelectionLine {
  const r = object(v), excluded = flag(r.excluded)
  const value = { itemId: selectionId(r.itemId), name: text(r.name), initialUnitPrice: money(r.initialUnitPrice), quantity: selectionId(r.quantity), note: nullableText(r.note), excluded, lineAmount: r.lineAmount === null ? null : money(r.lineAmount) }
  if (!value.name.trim() || excluded && value.lineAmount !== null || !excluded && (value.lineAmount === null || !sameMoney(value.lineAmount, value.initialUnitPrice * value.quantity))) return invalid()
  return value
}
export function parseSelection(value: unknown, restaurantId: number, reservationId: number): SelectionSnapshot {
  const r = object(value), mode = text(r.mode), active = flag(r.active)
  const canCreateSelection = flag(r.canCreateSelection)
  if (selectionId(r.restaurantId) !== restaurantId || selectionId(r.reservationId) !== reservationId || !['edit', 'reduceOnly', 'readOnly'].includes(mode) || !active && mode !== 'readOnly' || r.storageSupported !== true || canCreateSelection && (!active || mode !== 'edit') || r.canConvertToOrder !== false) return invalid()
  const items = list(r.items, line, v => v.itemId), total = money(r.calculableTotal)
  if (!sameMoney(items.reduce((sum, v) => sum + (v.lineAmount ?? 0), 0), total)) return invalid()
  const revision = r.revision === 0 ? 0 : selectionRevision(r.revision)
  if (revision === 0 && (items.length || mode !== 'readOnly')) return invalid()
  return { restaurantId, reservationId, revision, active, mode: mode as SelectionSnapshot['mode'], readOnlyReasonCode: nullableText(r.readOnlyReasonCode), storageSupported: true, canCreateSelection, canConvertToOrder: false, maxNoteLength: selectionId(r.maxNoteLength), items, calculableTotal: total, updatedAt: r.updatedAt === null ? null : date(r.updatedAt) }
}
// Sorğu və yerli arxiv eyni məhsul, miqdar və qeyd formatından istifadə edir.
export function parseSelectionDraftLines(value: unknown): SelectionWrite['items'] {
  return list(value, v => { const r = object(v); return { itemId: selectionId(r.itemId), quantity: selectionId(r.quantity), note: nullableText(r.note)?.trim() || null } }, v => v.itemId).sort((a, b) => a.itemId - b.itemId)
}
export function parseSelectionWrite(value: unknown): SelectionWrite {
  const r = object(value)
  return { requestId: requestId(r.requestId), expectedRevision: selectionRevision(r.expectedRevision), items: parseSelectionDraftLines(r.items) }
}
export function parseSelectionReceipt(value: unknown, restaurantId: number, reservationId: number, expectedRequestId: string): SelectionReceipt {
  const r = object(value), receipt = { requestId: requestId(r.requestId), appliedRevision: selectionRevision(r.appliedRevision), selection: parseSelection(r.selection, restaurantId, reservationId) }
  return receipt.requestId.toLowerCase() === expectedRequestId.toLowerCase() && receipt.selection.revision >= receipt.appliedRevision ? receipt : invalid()
}
export function parseSelectionHistory(value: unknown) {
  const r = object(value), pageIndex = selectionId(r.pageIndex), totalPages = r.totalPages === 0 ? 0 : selectionId(r.totalPages), totalCount = r.totalCount === 0 ? 0 : selectionId(r.totalCount)
  const items = list<SelectionHistoryEntry>(r.items, v => { const h = object(v); return { revision: selectionRevision(h.revision), requestId: requestId(h.requestId), changedAt: date(h.changedAt), items: list(h.items, v => { const l = object(v); return { itemId: selectionId(l.itemId), name: text(l.name), initialUnitPrice: money(l.initialUnitPrice), quantity: selectionId(l.quantity), note: nullableText(l.note) } }, v => v.itemId) } }, h => h.revision)
  if (items.length > totalCount || items.some((h, i) => i > 0 && h.revision >= items[i - 1].revision)) return invalid()
  return { items, pageIndex, totalPages, totalCount, hasPreviousPage: flag(r.hasPreviousPage), hasNextPage: flag(r.hasNextPage) }
}

// A write appends exactly one revision; the current snapshot may already be newer.
export function validateSelectionAppliedRevision(receipt: SelectionReceipt, expectedRevision: number) {
  if (receipt.appliedRevision !== expectedRevision + 1) return invalid()
  return receipt
}
