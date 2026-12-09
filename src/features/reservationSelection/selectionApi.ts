import { httpClient } from '../../shared/api/httpClient'
import { parseSelection, parseSelectionHistory, parseSelectionReceipt, parseSelectionWrite, validateSelectionAppliedRevision, selectionId, validSelectionRequestId } from './selectionContracts'
import type { SelectionWrite } from './types/SelectionWrite'

const customer = (id: number) => `/reservations/${selectionId(id)}/preselection`
const restaurant = (rid: number, id: number) => `/restaurants/${selectionId(rid)}/reservations/${selectionId(id)}/preselection`
const options = (signal?: AbortSignal) => ({ signal, cache: 'no-store' as const, sessionEffects: 'none' as const })
async function request(path: string, init: Parameters<typeof httpClient>[1]) {
  init?.signal?.throwIfAborted()
  try { const r = await httpClient<unknown>(path, init); init?.signal?.throwIfAborted(); return r.data }
  catch (e) { init?.signal?.throwIfAborted(); throw e }
}
export const selectionApi = {
  get: async (rid: number, id: number, viewer: 'customer' | 'restaurant', signal?: AbortSignal) => parseSelection(await request(viewer === 'customer' ? customer(id) : restaurant(rid, id), options(signal)), rid, id),
  history: async (rid: number, id: number, viewer: 'customer' | 'restaurant', page: number, signal?: AbortSignal) => parseSelectionHistory(await request(`${viewer === 'customer' ? customer(id) : restaurant(rid, id)}/history?pageIndex=${selectionId(page)}&pageSize=20`, options(signal))),
  update: async (rid: number, id: number, body: SelectionWrite, signal?: AbortSignal) => {
    const checked = parseSelectionWrite(body)
    return validateSelectionAppliedRevision(parseSelectionReceipt(await request(customer(id), { ...options(signal), method: 'PUT', skipAuthRefresh: true, body: JSON.stringify(checked) }), rid, id, checked.requestId), checked.expectedRevision)
  },
  recover: async (rid: number, id: number, requestId: string, signal?: AbortSignal) => {
    if (!validSelectionRequestId(requestId)) throw new Error('Invalid request identity')
    return parseSelectionReceipt(await request(`${customer(id)}/requests/${requestId}`, options(signal)), rid, id, requestId)
  },
}
