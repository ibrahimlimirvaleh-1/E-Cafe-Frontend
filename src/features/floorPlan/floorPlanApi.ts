import { fetchProtectedBlob, httpClient } from '../../shared/api/httpClient'
import type { FloorPlanPicture } from './FloorPlanPicture'

export const floorPlanOptions = { cache: 'no-store', skipAuthRefresh: true, sessionEffects: 'none' } as const
export const floorPlanId = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2147483647
const coordinate = (value: unknown) => typeof value === 'number' && value >= 0 && value <= 1

export function floorPlanRecord(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid floor plan response')
  return value as Record<string, unknown>
}

export function floorPlanRoot(restaurantId: number, audience: 'public' | 'admin' | 'manager') {
  if (!floorPlanId(restaurantId)) throw Error('Invalid floor plan restaurant')
  return `${audience === 'manager' ? '' : '/' + audience}/restaurants/${restaurantId}/floor-plan`
}

export function parseFloorPlanPicture(value: unknown, root: string, version?: number): FloorPlanPicture | null {
  if (value === null) return null
  const image = floorPlanRecord(value)
  const prefix = `/api/v1${root}/image/`
  if (typeof image.imageUrl !== 'string' || !image.imageUrl.startsWith(prefix) ||
    !floorPlanId(image.width) || !floorPlanId(image.height) || !Array.isArray(image.points)) throw Error('Invalid floor plan picture')
  const pathVersion = image.imageUrl.slice(prefix.length)
  if (!floorPlanId(Number(pathVersion)) || String(Number(pathVersion)) !== pathVersion || (version !== undefined && version !== Number(pathVersion))) throw Error('Invalid floor plan version')
  const ids = new Set<number>()
  for (const raw of image.points) {
    const point = floorPlanRecord(raw)
    if (!floorPlanId(point.tableId) || ids.has(point.tableId) || !Number.isInteger(point.tableNo) ||
      !floorPlanId(point.capacity) || !coordinate(point.x) || !coordinate(point.y)) throw Error('Invalid floor plan point')
    ids.add(point.tableId)
  }
  return image as unknown as FloorPlanPicture
}

export async function readPublicFloorPlan(restaurantId: number, signal: AbortSignal) {
  const root = floorPlanRoot(restaurantId, 'public')
  const result = await httpClient<unknown>(root, { ...floorPlanOptions, signal })
  const data = floorPlanRecord(result.data)
  if (!result.success || data.restaurantId !== restaurantId) throw Error('Invalid floor plan restaurant')
  return parseFloorPlanPicture(data.plan, root)
}

export async function fetchFloorPlanImage(plan: FloorPlanPicture, signal: AbortSignal) {
  const blob = await fetchProtectedBlob(plan.imageUrl, { ...floorPlanOptions, signal })
  signal.throwIfAborted()
  if (!blob.size || !['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) throw Error('Invalid floor plan media')
  return blob
}
