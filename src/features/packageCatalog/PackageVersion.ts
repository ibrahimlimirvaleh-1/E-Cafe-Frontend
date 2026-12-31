import type { PackageModule } from './PackageModule'

export type PackageVersion = {
  id: number
  version: number
  modules: PackageModule[]
  monthlyPrice?: number | null
  publishedAt: string
}
