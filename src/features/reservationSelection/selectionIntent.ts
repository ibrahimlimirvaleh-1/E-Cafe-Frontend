import { SelectionRecoveryError } from './SelectionRecoveryError'
import { parseSelectionDraftLines, parseSelectionWrite, validSelectionRequestId } from './selectionContracts'
import type { SelectionScope } from './types/SelectionScope'
import type { SelectionWrite } from './types/SelectionWrite'

export const selectionPointerKey = (s: SelectionScope) => `ecafe.selection.v1:${s.userId}:${s.restaurantId}:${s.reservationId}`
export const selectionPackageRejectionKey = (s: SelectionScope) => selectionPointerKey(s) + ':package-rejected'
const bodyKey = (s: SelectionScope) => selectionPointerKey(s) + ':' + s.sessionId
// Arxiv bərpa açarından ayrıdır və yalnız həmin istifadəçi, sessiya və rezervasiyaya aiddir.
const archiveKey = (s: SelectionScope) => 'ecafe.selection.archive.v1:' + JSON.stringify([s.userId, s.sessionId, s.restaurantId, s.reservationId])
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
// Yalnız cari UUID-nin paket rəddini saxlayır; sorğunun məzmunu dəyişmir.
export function rememberSelectionPackageRejection(scope: SelectionScope, requestId: string) {
  if (readSelectionPointer(scope) === requestId) stored(() => localStorage.setItem(selectionPackageRejectionKey(scope), requestId))
}

// Başqa UUID və ya rezervasiyanın rəddi bu sorğuya tətbiq olunmur.
export function hasSelectionPackageRejection(scope: SelectionScope, requestId: string) {
  return stored(() => localStorage.getItem(selectionPackageRejectionKey(scope))) === requestId
}

// Yalnız eyni UUID-nin bu tabdakı gövdəsini arxivləşdirir. Saxlama təsdiqlənməzsə təmizləmə aparılmır.
export function archiveRejectedSelectionIntent(scope: SelectionScope, requestId: string) {
  const intent = readSelectionIntent(scope)
  if (!scope.sessionId || intent?.requestId !== requestId || readSelectionPointer(scope) !== requestId) return null
  const key = archiveKey(scope), value = JSON.stringify(intent.items)
  stored(() => {
    sessionStorage.setItem(key, value)
    if (sessionStorage.getItem(key) !== value) return invalid()
  })
  return intent.items
}

// Zədələnmiş yerli arxiv serverdən təsdiqlənmiş seçimin və tarixçənin oxunmasına mane olmur.
export function readSelectionDraftArchive(scope: SelectionScope) {
  if (!scope.sessionId) return null
  try {
    const value = sessionStorage.getItem(archiveKey(scope))
    return value === null ? null : parseSelectionDraftLines(JSON.parse(value))
  } catch { return null }
}

export function clearSelectionIntent(scope: SelectionScope, requestId: string) {
  if (readSelectionPointer(scope) === requestId) stored(() => localStorage.removeItem(selectionPointerKey(scope)))
  if (readSelectionIntent(scope)?.requestId === requestId) stored(() => sessionStorage.removeItem(bodyKey(scope)))
  if (hasSelectionPackageRejection(scope, requestId)) stored(() => localStorage.removeItem(selectionPackageRejectionKey(scope)))
}
export async function withSelectionLock<T>(scope: SelectionScope, work: () => Promise<T>) {
  if (!navigator.locks?.request) return invalid()
  return navigator.locks.request(selectionPointerKey(scope), { ifAvailable: true }, async lock => {
    if (!lock) throw new SelectionRecoveryError('busy')
    return work()
  })
}
