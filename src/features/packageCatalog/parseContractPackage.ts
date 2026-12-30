import type { ContractPackageSnapshot } from './ContractPackageSnapshot'
import { isPackageModule } from './packageCatalog'

function positiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
}

export function parseContractPackage(value: unknown): ContractPackageSnapshot | null | undefined {
  if (value === null) return null
  if (!value || typeof value !== 'object') return undefined
  const snapshot = value as Record<string, unknown>
  if (!positiveInt(snapshot.id) || !positiveInt(snapshot.versionId) || !positiveInt(snapshot.version) ||
    typeof snapshot.name !== 'string' || !Array.isArray(snapshot.modules) || !snapshot.modules.every(isPackageModule)) return undefined
  return { id: snapshot.id, versionId: snapshot.versionId, version: snapshot.version, name: snapshot.name, modules: snapshot.modules }
}
