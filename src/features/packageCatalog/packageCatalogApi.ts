import { httpClient } from '../../shared/api/httpClient'
import { i18n } from '../../shared/i18n/i18n'
import type { AdminPackage } from './AdminPackage'
import type { AdminPackageDetail } from './AdminPackageDetail'
import type { PackageModule } from './PackageModule'
import type { PublishedPackage } from './PublishedPackage'
import { isPackageModule } from './packageCatalog'

const adminRoot = '/admin/packages'
const publicRoot = '/public/packages'

async function read<T>(path: string, signal: AbortSignal, isPublic = false) {
  return (await httpClient<T>(path, {
    cache: 'no-store', signal,
    ...(isPublic ? { skipAuthRefresh: true, sessionEffects: 'none' } as const : {}),
  })).data
}

async function write<T>(path: string, method: 'POST' | 'PUT', body: object) {
  return (await httpClient<T>(path, { method, body: JSON.stringify(body) })).data
}

async function readList<T>(path: string, signal: AbortSignal, isPublic = false) {
  const data = await read<T[]>(path, signal, isPublic)
  if (!Array.isArray(data)) throw new Error(i18n.t('ui.packageCatalog.readFailed'))
  return data
}

export const packageCatalogApi = {
  listPublished: async (signal: AbortSignal) => {
    const data = await readList<PublishedPackage>(publicRoot, signal, true)
    if (data.some(pack => !pack || !Number.isSafeInteger(pack.id) || pack.id <= 0 || typeof pack.name !== 'string' ||
      !pack.currentVersion || !Number.isSafeInteger(pack.currentVersion.id) || pack.currentVersion.id <= 0 ||
      !Array.isArray(pack.currentVersion.modules) || !pack.currentVersion.modules.every(isPackageModule))) {
      throw new Error(i18n.t('ui.packageCatalog.readFailed'))
    }
    return data
  },
  listAdmin: (signal: AbortSignal) => readList<AdminPackage>(adminRoot, signal),
  get: (id: number, signal: AbortSignal) => read<AdminPackageDetail>(`${adminRoot}/${id}`, signal),
  create: (name: string, internalDescription: string, modules: PackageModule[], isComingSoon: boolean, monthlyPrice?: number) =>
    write<AdminPackageDetail>(adminRoot, 'POST', { name, internalDescription, modules, isComingSoon, monthlyPrice }),
  updateMetadata: (id: number, expectedRevision: number, name: string, internalDescription: string) =>
    write<AdminPackageDetail>(`${adminRoot}/${id}/metadata`, 'PUT', { expectedRevision, name, internalDescription }),
  saveDraft: (id: number, expectedRevision: number, modules: PackageModule[], monthlyPrice?: number) =>
    write<AdminPackageDetail>(`${adminRoot}/${id}/draft`, 'PUT', { expectedRevision, modules, monthlyPrice }),
  publish: (id: number, expectedRevision: number) =>
    write<AdminPackageDetail>(`${adminRoot}/${id}/publish`, 'POST', { expectedRevision }),
  archive: (id: number, expectedRevision: number) =>
    write<AdminPackageDetail>(`${adminRoot}/${id}/archive`, 'POST', { expectedRevision }),
}
