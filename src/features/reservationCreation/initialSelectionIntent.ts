import { parseInitialSelectionRequest } from './initialSelectionContracts'
import type { InitialSelectionRequest } from './types/InitialSelectionRequest'
import type { InitialSelectionScope } from './types/InitialSelectionScope'
import { validSelectionRequestId } from '../reservationSelection/selectionContracts'
import { InitialSelectionRecoveryError } from './InitialSelectionRecoveryError'
const storage = <T>(work: () => T) => { try { return work() } catch { throw new InitialSelectionRecoveryError('storageUnavailable') } }
export const initialSelectionKey = (s: InitialSelectionScope) => 'ecafe.reservation-selection-create.v1:' + JSON.stringify([s.userId, s.restaurantId, s.tableId, s.reservedAt, s.peopleCount])
const privateKey = (s: InitialSelectionScope) => initialSelectionKey(s) + ':' + s.sessionId
export const initialSelectionDraftKey = (scope: InitialSelectionScope) => privateKey(scope) + ':draft'
export function readInitialPointer(s: InitialSelectionScope) { return storage(() => { const id = localStorage.getItem(initialSelectionKey(s)); if (id !== null && !validSelectionRequestId(id)) throw new Error('Invalid pointer'); return id }) }
export function readInitialIntent(s: InitialSelectionScope) { return storage(() => { const raw = sessionStorage.getItem(privateKey(s)); if (raw === null) return null; const body = parseInitialSelectionRequest(JSON.parse(raw)); if (body.tableId !== s.tableId || body.reservedAt !== s.reservedAt || body.peopleCount !== s.peopleCount) throw new Error('Wrong booking scope'); return body }) }
export function storeInitialIntent(s: InitialSelectionScope, body: InitialSelectionRequest) {
  const checked = parseInitialSelectionRequest(body), previous = readInitialPointer(s)
  if (checked.tableId !== s.tableId || checked.reservedAt !== s.reservedAt || checked.peopleCount !== s.peopleCount) throw new InitialSelectionRecoveryError('storageUnavailable')
  if (previous && previous !== checked.preselectionRequestId) throw new InitialSelectionRecoveryError('busy')
  storage(() => { sessionStorage.setItem(privateKey(s), JSON.stringify(checked)); localStorage.setItem(initialSelectionKey(s), checked.preselectionRequestId) })
}
export function clearInitialIntent(s: InitialSelectionScope, requestId: string) { storage(() => { if (readInitialPointer(s) === requestId) localStorage.removeItem(initialSelectionKey(s)); if (readInitialIntent(s)?.preselectionRequestId === requestId) sessionStorage.removeItem(privateKey(s)) }) }
export async function withInitialSelectionLock<T>(s: InitialSelectionScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) throw new InitialSelectionRecoveryError('storageUnavailable')
  return navigator.locks.request(initialSelectionKey(s), { ifAvailable: true }, lock => { if (!lock) throw new InitialSelectionRecoveryError('busy'); return work() })
}
