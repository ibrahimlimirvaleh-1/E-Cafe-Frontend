import { floorPlanId, floorPlanRecord } from './floorPlanApi'
import type { FloorPlanOperation } from './FloorPlanOperation'
import type { FloorPlanPointer } from './FloorPlanPointer'

export function encodeFloorPlanPointer(operation: FloorPlanOperation) {
  const { requestId, expectedVersion } = operation
  const base = { requestId, expectedVersion }
  switch (operation.kind) {
    case 'image': return JSON.stringify(base)
    case 'setting': return JSON.stringify({ ...base, intent: { ...base, kind: operation.kind, enabled: operation.enabled } })
    case 'delete': return JSON.stringify({ ...base, intent: { ...base, kind: operation.kind } })
    case 'points': return JSON.stringify({ ...base, intent: { ...base, kind: operation.kind, points: operation.points.map(({ tableId, x, y }) => ({ tableId, x, y })) } })
  }
}

const validCoordinate = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1 && value === Number(value.toFixed(6))

export function parseFloorPlanPointer(raw: string | null, audience: 'admin' | 'manager'): FloorPlanPointer | null {
  if (raw === null) return null
  try {
    const { requestId, expectedVersion, intent, appliedVersion, rejectedPoints } = floorPlanRecord(JSON.parse(raw))
    if (typeof requestId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(requestId) ||
      (expectedVersion !== 0 && !floorPlanId(expectedVersion))) return null
    const original = { requestId, expectedVersion }
    const base = { ...original, ...((appliedVersion === 0 || floorPlanId(appliedVersion)) &&
      appliedVersion >= expectedVersion ? { appliedVersion } : {}) }
    if (!intent || typeof intent !== 'object') return base
    const data = floorPlanRecord(intent)
    if (data.requestId !== requestId || data.expectedVersion !== expectedVersion) return base
    if (audience === 'admin') return data.kind === 'setting' && typeof data.enabled === 'boolean'
      ? { ...base, intent: { ...original, kind: 'setting', enabled: data.enabled } } : base
    if (data.kind === 'delete') return { ...base, intent: { ...original, kind: 'delete' } }
    if (data.kind !== 'points' || !Array.isArray(data.points) || data.points.length > 256) return base
    const ids = new Set<string>()
    const points = []
    for (const value of data.points) {
      const { tableId, x, y } = floorPlanRecord(value)
      if (typeof tableId !== 'string' || !floorPlanId(Number(tableId)) || String(Number(tableId)) !== tableId ||
        ids.has(tableId) || !validCoordinate(x) || !validCoordinate(y)) return base
      ids.add(tableId)
      points.push({ tableId, x, y })
    }
    return { ...base, intent: { ...original, kind: 'points', points }, ...(rejectedPoints === true ? { rejectedPoints } : {}) }
  } catch { return null }
}
