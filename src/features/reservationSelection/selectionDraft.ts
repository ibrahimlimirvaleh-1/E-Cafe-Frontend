import type { SelectionDraftLine } from './types/SelectionDraftLine'
import type { SelectionSnapshot } from './types/SelectionSnapshot'

export const draftFromSelection = (selection: SelectionSnapshot): SelectionDraftLine[] => selection.items.map(({ itemId, quantity, note }) => ({ itemId, quantity, note }))
export function validSelectionDraft(selection: SelectionSnapshot, draft: SelectionDraftLine[], noteLimit: number) {
  if (!selection.active || selection.mode === 'readOnly' || new Set(draft.map(v => v.itemId)).size !== draft.length) return false
  return draft.every(v => {
    const saved = selection.items.find(s => s.itemId === v.itemId)
    if (!Number.isSafeInteger(v.itemId) || v.itemId < 1 || v.itemId > 2147483647 || !Number.isSafeInteger(v.quantity) || v.quantity < 1 || v.quantity > 2147483647 || (v.note?.length ?? 0) > noteLimit) return false
    if (saved?.excluded) return v.quantity === saved.quantity && v.note === saved.note
    if (selection.mode === 'reduceOnly') return Boolean(saved && v.quantity <= saved.quantity && v.note === saved.note)
    return Boolean(saved || selection.canCreateSelection && selection.mode === 'edit')
  })
}
export function selectionDraftChanged(selection: SelectionSnapshot, draft: SelectionDraftLine[]) {
  const signature = (items: SelectionDraftLine[]) => JSON.stringify([...items].sort((a, b) => a.itemId - b.itemId))
  return signature(draft) !== signature(draftFromSelection(selection))
}
