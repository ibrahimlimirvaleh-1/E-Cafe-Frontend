import { i18n } from '../../shared/i18n/i18n'
import { mapMenuItem } from '../../shared/api/mappers'
import { money, object, text, date, flag, uuid, offerId as id, offerRevision as revision } from '../arrivalOffer/arrivalOfferValues'
import { parseSelection } from '../reservationSelection/selectionContracts'
import type { InitialSelectionRequest } from './types/InitialSelectionRequest'
import type { InitialSelectionReceipt } from './types/InitialSelectionReceipt'
import type { SelectionMenuItem } from './types/SelectionMenuItem'
export const selectionNoteLimit = 500
const fail = (): never => { throw new Error(i18n.t('ui.reservationCreate.invalidResponse')) }
export function parseInitialDraftItems(value: unknown) {
  if (!Array.isArray(value)) return fail()
  const items = value.map(value => { const l = object(value), note = l.note == null ? null : text(l.note); if ((note?.length || 0) > selectionNoteLimit) return fail(); return { itemId: id(l.itemId), quantity: id(l.quantity), note } })
  if (new Set(items.map(l => l.itemId)).size !== items.length) return fail()
  return items
}
export function parseInitialSelectionRequest(value: unknown): InitialSelectionRequest {
  const r = object(value), peopleCount = id(r.peopleCount)
  if (peopleCount > 100 || !Array.isArray(r.preselectionItems) || !r.preselectionItems.length) return fail()
  const items = r.preselectionItems.map(value => { const l = object(value), note = l.note == null ? null : text(l.note).trim() || null; if ((note?.length || 0) > selectionNoteLimit) return fail(); return { itemId: id(l.itemId), quantity: id(l.quantity), note } }).sort((a, b) => a.itemId - b.itemId)
  if (new Set(items.map(l => l.itemId)).size !== items.length) return fail()
  const note = r.note == null ? null : text(r.note).trim() || null
  return { tableId: id(r.tableId), reservedAt: date(r.reservedAt), peopleCount, note, acceptsLimitedSeating: flag(r.acceptsLimitedSeating), expectedDepositAmount: money(r.expectedDepositAmount), preselectionRequestId: uuid(r.preselectionRequestId), preselectionItems: items }
}
export function parseInitialSelectionReceipt(value: unknown, restaurantId: number, expectedRequestId: string, creationResponse = false): InitialSelectionReceipt {
  const r = object(value), result = { reservationId: id(creationResponse ? r.id : r.reservationId), restaurantId: id(r.restaurantId), revision: revision(creationResponse ? r.preselectionRevision : r.revision), requestId: uuid(creationResponse ? r.preselectionRequestId : r.requestId) }
  return result.restaurantId === restaurantId && result.requestId === expectedRequestId.toLowerCase() ? result : fail()
}
export function verifyInitialSelection(value: unknown, receipt: InitialSelectionReceipt, body?: InitialSelectionRequest) {
  const saved = parseSelection(value, receipt.restaurantId, receipt.reservationId)
  if (saved.revision < receipt.revision || saved.revision === 0) return fail()
  if (body && saved.revision === 1 && (saved.items.length !== body.preselectionItems.length || body.preselectionItems.some(line => { const actual = saved.items.find(l => l.itemId === line.itemId); return !actual || actual.quantity !== line.quantity || actual.note !== line.note }))) return fail()
  return saved
}
export function parseSelectionMenu(value: unknown, restaurantId: number): SelectionMenuItem[] {
  if (!Array.isArray(value)) return fail()
  const categoryIds = new Set<number>(), itemIds = new Set<number>(), items: SelectionMenuItem[] = []
  for (const category of value) {
    const c = object(category), categoryId = id(c.id), categoryName = text(c.name)
    if (!categoryName.trim() || categoryIds.has(categoryId) || !Array.isArray(c.items)) return fail()
    categoryIds.add(categoryId)
    for (const value of c.items) {
      const l = object(value), itemId = id(l.id), name = text(l.name), basePrice = money(l.basePrice)
      if (!name.trim() || itemIds.has(itemId)) return fail()
      itemIds.add(itemId)
      const fileUrl = l.fileUrl == null ? null : text(l.fileUrl)
      const mapped = mapMenuItem({ ...l, id: itemId, name, basePrice, categoryId, categoryName }, String(restaurantId))
      items.push({ ...mapped, itemId, price: basePrice, image: fileUrl ? mapped.image : '' })
    }
  }
  return items
}
