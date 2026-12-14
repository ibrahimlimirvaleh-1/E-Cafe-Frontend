import { httpClient } from '../../shared/api/httpClient'
import { endpoints } from '../../shared/api/endpoints'
import { selectionId, validSelectionRequestId } from '../reservationSelection/selectionContracts'
import { parseInitialSelectionReceipt, parseInitialSelectionRequest, parseSelectionMenu, verifyInitialSelection } from './initialSelectionContracts'
import type { InitialSelectionRequest } from './types/InitialSelectionRequest'
import type { InitialSelectionReceipt } from './types/InitialSelectionReceipt'
async function request(path: string, signal: AbortSignal, body?: InitialSelectionRequest) {
  signal.throwIfAborted()
  const result = await httpClient<unknown>(path, { signal, cache: 'no-store', sessionEffects: 'none', ...(body ? { method: 'POST', skipAuthRefresh: true, body: JSON.stringify(body) } : {}) })
  signal.throwIfAborted(); return result.data
}
const createPath = (rid: number) => endpoints.reservations.create(String(selectionId(rid)))
export const initialSelectionApi = {
  create: async (rid: number, body: InitialSelectionRequest, signal: AbortSignal) => { const checked = parseInitialSelectionRequest(body); return parseInitialSelectionReceipt(await request(createPath(rid), signal, checked), rid, checked.preselectionRequestId, true) },
  lookup: async (rid: number, requestId: string, signal: AbortSignal) => { if (!validSelectionRequestId(requestId)) throw new Error('Invalid request identity'); return parseInitialSelectionReceipt(await request(createPath(rid) + '/preselection-requests/' + requestId.toLowerCase(), signal), rid, requestId) },
  verify: async (receipt: InitialSelectionReceipt, signal: AbortSignal, body?: InitialSelectionRequest) => verifyInitialSelection(await request(`/reservations/${selectionId(receipt.reservationId)}/preselection`, signal), receipt, body),
  menu: async (rid: number, signal: AbortSignal) => parseSelectionMenu(await request(endpoints.publicRestaurant.menu(String(selectionId(rid))), signal), rid),
}
