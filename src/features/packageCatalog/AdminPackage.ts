import type { PackageModule } from './PackageModule'
import type { PackageVersion } from './PackageVersion'

export type AdminPackage = {
  id: number
  name: string
  internalDescription: string | null
  revision: number
  isComingSoon: boolean
  isArchived: boolean
  draftModules: PackageModule[]
  draftMonthlyPrice?: number | null
  currentVersion: PackageVersion | null
}
