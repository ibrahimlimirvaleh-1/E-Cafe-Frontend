import type { PreselectionAvailability } from './PreselectionAvailability'

export type PreselectionSetting = PreselectionAvailability & {
  version: number
  canEnable: boolean
  blockers: string[]
}
