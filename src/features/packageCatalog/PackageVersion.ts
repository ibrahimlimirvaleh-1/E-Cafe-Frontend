import type { PackageModule } from './PackageModule'

export type PackageVersion = {
  id: number
  version: number
  modules: PackageModule[]
  publishedAt: string
}
