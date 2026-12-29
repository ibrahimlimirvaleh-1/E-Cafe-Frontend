import type { FloorPlanOperation } from './FloorPlanOperation'

export type FloorPlanPointer = Pick<FloorPlanOperation, 'requestId' | 'expectedVersion'> & {
  intent?: Exclude<FloorPlanOperation, { kind: 'image' }>
  appliedVersion?: number
  rejectedPoints?: true
}
