import type { FloorPlanPoint } from './FloorPlanPoint'

export type FloorPlanOperation = {
  requestId: string
  expectedVersion: number
} & (
  | { kind: 'setting'; enabled: boolean }
  | { kind: 'image'; file: File }
  | { kind: 'points'; points: readonly FloorPlanPoint[] }
  | { kind: 'delete' }
)
