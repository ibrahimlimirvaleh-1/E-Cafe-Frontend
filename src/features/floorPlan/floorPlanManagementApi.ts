import { httpClient } from '../../shared/api/httpClient'
import { floorPlanId, floorPlanOptions, floorPlanRecord, floorPlanRoot, parseFloorPlanPicture } from './floorPlanApi'
import type { FloorPlanContext } from './FloorPlanContext'
import type { FloorPlanOperation } from './FloorPlanOperation'

const isVersion = (value: unknown): value is number => value === 0 || floorPlanId(value)
export const floorPlanImageTypes = 'image/jpeg,image/png,image/webp'

export async function readFloorPlanContext(restaurantId: number, audience: 'admin' | 'manager', signal: AbortSignal) {
  const root = floorPlanRoot(restaurantId, audience)
  const result = await httpClient<unknown>(root, { ...floorPlanOptions, signal })
  const data = floorPlanRecord(result.data)
  if (!result.success || data.restaurantId !== restaurantId || !isVersion(data.version) || typeof data.enabled !== 'boolean' ||
    typeof data.hasPlan !== 'boolean' || typeof data.canManage !== 'boolean') throw Error('Invalid floor plan context')
  const plan = parseFloorPlanPicture(data.plan, root, data.version)
  if (audience === 'admin' ? plan !== null || data.canManage : data.hasPlan !== Boolean(plan) || data.canManage && !data.enabled) throw Error('Invalid floor plan capability')
  return { ...data, plan } as FloorPlanContext
}

export async function submitFloorPlanOperation(restaurantId: number, audience: 'admin' | 'manager', operation: FloorPlanOperation, signal: AbortSignal) {
  if ((audience === 'admin') !== (operation.kind === 'setting')) throw Error('Invalid floor plan operation')
  const { requestId, expectedVersion } = operation
  const root = floorPlanRoot(restaurantId, audience)
  let path = root
  let payload: object = { requestId, expectedVersion }
  if (operation.kind === 'image') {
    const body = new FormData()
    body.append('requestId', requestId)
    body.append('expectedVersion', String(expectedVersion))
    body.append('image', operation.file)
    const result = await httpClient<unknown>(root + '/image', { ...floorPlanOptions, signal, method: 'PUT', body })
    return checkReceipt(result.success, result.data, restaurantId, requestId, expectedVersion)
  }
  if (operation.kind === 'setting') {
    path += '/setting'
    payload = { requestId, expectedVersion, enabled: operation.enabled }
  } else if (operation.kind === 'points') {
    path += '/points'
    payload = { requestId, expectedVersion, points: operation.points.map(({ tableId, x, y }) => ({ tableId: Number(tableId), x, y })) }
  }
  const result = await httpClient<unknown>(path, { ...floorPlanOptions, signal, method: operation.kind === 'delete' ? 'DELETE' : 'PUT', body: JSON.stringify(payload) })
  return checkReceipt(result.success, result.data, restaurantId, requestId, expectedVersion)
}

export async function lookupFloorPlanOperation(restaurantId: number, audience: 'admin' | 'manager', requestId: string, expectedVersion: number, signal: AbortSignal) {
  const result = await httpClient<unknown>(floorPlanRoot(restaurantId, audience) + '/operations/' + encodeURIComponent(requestId), { ...floorPlanOptions, signal })
  return checkReceipt(result.success, result.data, restaurantId, requestId, expectedVersion)
}

function checkReceipt(success: boolean, value: unknown, restaurantId: number, requestId: string, expectedVersion: number) {
  const receipt = floorPlanRecord(value)
  if (!success || receipt.requestId !== requestId || receipt.restaurantId !== restaurantId ||
    !isVersion(receipt.version) || receipt.version < expectedVersion ||
    typeof receipt.enabled !== 'boolean' || typeof receipt.hasPlan !== 'boolean') throw Error('Invalid floor plan receipt')
  return receipt.version
}
