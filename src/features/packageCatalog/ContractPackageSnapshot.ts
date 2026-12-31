import type { PackageModule } from './PackageModule'

export type ContractPackageSnapshot = {
  id: number
  versionId: number
  version: number
  name: string
  modules: PackageModule[]
  monthlyPrice?: number | null
}
