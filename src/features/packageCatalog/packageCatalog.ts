import type { PackageModule } from './PackageModule'

export const adminPackagesPath = '/admin/packages'
export const restaurantSalesPath = '/restoranlar-ucun'
export const publicPackagesPath = `${restaurantSalesPath}/paketler`

export const packageModules = ['orders', 'kitchen', 'reports'] as const satisfies readonly PackageModule[]
export const baseFeatureKeys = [
  'ui.packageCatalog.baseProfile',
  'ui.packageCatalog.baseMenu',
  'ui.packageCatalog.baseHours',
  'ui.packageCatalog.baseReservations',
] as const

export const packageAddOnKeys = {
  floorPlanIncluded: 'ui.packageCatalog.floorPlan',
  panoramaAgreed: 'ui.packageCatalog.panorama',
} as const

export const packageModuleKeys = {
  orders: 'ui.packageCatalog.moduleOrders',
  kitchen: 'ui.packageCatalog.moduleKitchen',
  reports: 'ui.packageCatalog.moduleReports',
} as const satisfies Record<PackageModule, string>

export const packageModuleDependencies = { kitchen: 'orders' } as Partial<Record<PackageModule, PackageModule>>

export function isPackageModule(value: unknown): value is PackageModule {
  return packageModules.some(module => module === value)
}

export function changePackageModule(modules: readonly PackageModule[], module: PackageModule, checked: boolean) {
  const next = new Set(modules)
  if (checked) {
    const required = packageModuleDependencies[module]
    if (!required || next.has(required)) next.add(module)
  } else {
    next.delete(module)
    for (const item of next) if (packageModuleDependencies[item] === module) next.delete(item)
  }
  return packageModules.filter(item => next.has(item))
}

export function packageModuleDiff(previous: readonly PackageModule[], next: readonly PackageModule[]) {
  return {
    added: next.filter(module => !previous.includes(module)),
    removed: previous.filter(module => !next.includes(module)),
  }
}
