import type { PackageVersion } from './PackageVersion'

export type PublishedPackage = {
  id: number
  name: string
  currentVersion: PackageVersion
}
