import type { AdminPackage } from './AdminPackage'
import type { PackageVersion } from './PackageVersion'

export type AdminPackageDetail = AdminPackage & { versions: PackageVersion[] }
