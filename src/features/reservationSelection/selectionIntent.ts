import { SelectionRecoveryError } from './SelectionRecoveryError'
import { parseSelectionWrite, validSelectionRequestId } from './selectionContracts'
import type { SelectionScope } from './types/SelectionScope'
import type { SelectionWrite } from './types/SelectionWrite'

export const selectionPointerKey = (s: SelectionScope) => `ecafe.selection.v1:${s.userId}:${s.restaurantId}:${s.reservationId}`
const bodyKey = (s: SelectionScope) => selectionPointerKey(s) + ':' + s.sessionId
const invalid = (): never => { throw new SelectionRecoveryError('storageUnavailable') }
function stored<T>(work: () => T): T { try { return work() } catch { return invalid() } }
export function readSelectionPointer(scope: SelectionScope): string | null {
  const raw = stored(() => localStorage.getItem(selectionPointerKey(scope)))
  if (raw === null) return null
  return validSelectionRequestId(raw) ? raw.toLowerCase() : invalid()
}
export function readSelectionIntent(scope: SelectionScope): SelectionWrite | null {
  const raw = stored(() => sessionStorage.getItem(bodyKey(scope)))
  if (raw === null) return null
  try { return parseSelectionWrite(JSON.parse(raw)) } catch { return invalid() }
}
export function storeSelectionIntent(scope: SelectionScope, body: SelectionWrite) {
  const checked = parseSelectionWrite(body), prior = readSelectionPointer(scope)
  if (!scope.sessionId || prior && prior !== checked.requestId) return invalid()
  stored(() => { sessionStorage.setItem(bodyKey(scope), JSON.stringify(checked)); localStorage.setItem(selectionPointerKey(scope), checked.requestId) })
}
export function clearSelectionIntent(scope: SelectionScope, requestId: string) {
  if (readSelectionPointer(scope) === requestId) stored(() => localStorage.removeItem(selectionPointerKey(scope)))
  if (readSelectionIntent(scope)?.requestId === requestId) stored(() => sessionStorage.removeItem(bodyKey(scope)))
}
export async function withSelectionLock<T>(scope: SelectionScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) return invalid()
  return navigator.locks.request(selectionPointerKey(scope), { ifAvailable: true }, async lock => {
    if (!lock) throw new SelectionRecoveryError('busy')
    return work()
  })
}
