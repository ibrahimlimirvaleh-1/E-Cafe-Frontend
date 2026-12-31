import { Archive, PackagePlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import type { AdminPackage } from '../../features/packageCatalog/AdminPackage'
import type { AdminPackageDetail } from '../../features/packageCatalog/AdminPackageDetail'
import { PackageCatalogConfirmation } from '../../features/packageCatalog/PackageCatalogConfirmation'
import { PackageFeatureList } from '../../features/packageCatalog/PackageFeatureList'
import type { PackageModule } from '../../features/packageCatalog/PackageModule'
import { PackageModuleEditor } from '../../features/packageCatalog/PackageModuleEditor'
import { PackageVersionDiff } from '../../features/packageCatalog/PackageVersionDiff'
import { adminPackagesPath, packageModuleDiff } from '../../features/packageCatalog/packageCatalog'
import { packageCatalogApi } from '../../features/packageCatalog/packageCatalogApi'
import { formatPackageMoney, isMonthlyPrice, maxPriceEntry, parsePriceEntry } from '../../features/packageCatalog/packageMoney'
import { usePackageMutation } from '../../features/packageCatalog/usePackageMutation'
import { useAsyncData, useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { Badge } from '../../shared/ui/Badge'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { TextField, TextareaField } from '../../shared/ui/FormField'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { formatDateInBaku } from '../../shared/lib/dateFormatting'
import '../../features/packageCatalog/package-catalog.css'
import '../../features/packageCatalog/package-admin.css'

// Mirrors the package metadata limits in the server validation policy.
const nameMaxLength = 160
const descriptionMaxLength = 1000

function PackageStatus({ pack }: { pack: AdminPackage }) {
  const { t } = useTranslation()
  if (pack.isArchived) return <Badge tone="neutral">{t('ui.packageCatalog.archived')}</Badge>
  if (pack.isComingSoon) return <Badge tone="warning">{t('ui.packageCatalog.comingSoon')}</Badge>
  if (pack.currentVersion) return <Badge tone="success">{t('ui.packageCatalog.published')}</Badge>
  return <Badge tone="neutral">{t('ui.packageCatalog.draft')}</Badge>
}

function PackageLoadState({ loading, retry }: { loading: boolean; retry: () => void }) {
  const { t } = useTranslation()
  if (loading) return <StatusMessage tone="info">{t('ui.packageCatalog.loading')}</StatusMessage>
  return <div className="package-stack">
    <StatusMessage tone="danger">{t('ui.packageCatalog.readFailed')}</StatusMessage>
    <div><Button type="button" variant="secondary" onClick={retry}>{t('ui.content.retry')}</Button></div>
  </div>
}

function PackageList() {
  const { t } = useTranslation()
  const [reload, setReload] = useState(0)
  const { data: packages, isLoading, error } = useAsyncData(packageCatalogApi.listAdmin, [], [reload])
  return (
    <main className="admin-page package-admin">
      <PageHeader title={t('ui.packageCatalog.title')}
        action={<ButtonLink to={`${adminPackagesPath}/new`}><PackagePlus size={17} aria-hidden="true" />{t('ui.packageCatalog.create')}</ButtonLink>} />
      {isLoading || error ? <PackageLoadState loading={isLoading} retry={() => setReload(value => value + 1)} />
        : !packages.length ? <StatusMessage tone="info">{t('ui.packageCatalog.noPackages')}</StatusMessage>
          : (
            <ul className="package-admin__list">
              {packages.map(pack => (
                <li key={pack.id}>
                  <Link to={`${adminPackagesPath}/${pack.id}`}>
                    <span>{pack.name}{pack.currentVersion ? <small>{t('ui.packageCatalog.version', { version: pack.currentVersion.version })}</small> : null}</span>
                    <PackageStatus pack={pack} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
    </main>
  )
}

function CreatePackage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [modules, setModules] = useState<PackageModule[]>([])
  const [price, setPrice] = useState('')
  const monthlyPrice = parsePriceEntry(price, false)
  const [comingSoon, setComingSoon] = useState(false)
  const mutation = usePackageMutation()

  return (
    <main className="admin-page narrow package-admin">
      <PageHeader title={t('ui.packageCatalog.create')} />
      <form className="form-card" onSubmit={event => {
        event.preventDefault()
        if (name.trim() && monthlyPrice !== undefined) void mutation.run(
          () => packageCatalogApi.create(name.trim(), description.trim(), modules, comingSoon, monthlyPrice ?? undefined),
          pack => navigate(`${adminPackagesPath}/${pack.id}`, { replace: true }),
        )
      }}>
        <TextField label={t('ui.packageCatalog.name')} type="text" required maxLength={nameMaxLength} value={name} disabled={mutation.busy} onChange={event => setName(event.target.value)} />
        <TextareaField label={t('ui.packageCatalog.internalDescription')} rows={3} maxLength={descriptionMaxLength} value={description} disabled={mutation.busy} onChange={event => setDescription(event.target.value)} />
        <section>
          <h2>{t('ui.packageCatalog.baseFeatures')}</h2>
          <PackageFeatureList base />
        </section>
        <PackageModuleEditor value={modules} onChange={setModules} disabled={mutation.busy} />
        <TextField label={t('ui.packageCatalog.monthlyPrice')} type="number" min="0.01" max={maxPriceEntry} step="0.01"
          value={price} onChange={event => setPrice(event.target.value)} disabled={mutation.busy}
          error={monthlyPrice === undefined ? t('ui.packageCatalog.invalidMonthlyPrice') : undefined} />
        <label className="package-admin__checkbox">
          <input type="checkbox" checked={comingSoon} disabled={mutation.busy} onChange={event => setComingSoon(event.target.checked)} />
          {t('ui.packageCatalog.comingSoon')}
        </label>
        {mutation.error ? <StatusMessage tone="danger">{mutation.error}</StatusMessage> : null}
        <div className="form-actions">
          <Button disabled={mutation.busy || mutation.needsRefresh || !name.trim() || monthlyPrice === undefined} type="submit">
            {t(mutation.busy ? 'ui.packageCatalog.saving' : 'ui.packageCatalog.saveDraft')}
          </Button>
          <ButtonLink to={adminPackagesPath} variant="secondary">{t('ui.common.cancel')}</ButtonLink>
        </div>
      </form>
    </main>
  )
}

function PackageEditor({ pack, refresh, onChanged }: {
  pack: AdminPackageDetail
  refresh: () => void
  onChanged: (pack: AdminPackageDetail) => void
}) {
  const { t } = useTranslation()
  const mutation = usePackageMutation()
  const [name, setName] = useState(pack.name)
  const [description, setDescription] = useState(pack.internalDescription ?? '')
  const initial = pack.draftModules
  const [modules, setModules] = useState(initial)
  const [price, setPrice] = useState(() => String(pack.draftMonthlyPrice ?? ''))
  const monthlyPrice = parsePriceEntry(price, false)
  const savedPrice = isMonthlyPrice(pack.draftMonthlyPrice) ? pack.draftMonthlyPrice : null
  const [intent, setIntent] = useState<'publish' | 'archive' | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const diff = packageModuleDiff(initial, modules)
  const dirty = diff.added.length > 0 || diff.removed.length > 0 || (monthlyPrice != null && monthlyPrice !== savedPrice)
  const baseModules = pack.currentVersion?.modules ?? []
  const title = intent === 'archive' ? 'ui.packageCatalog.archive' : 'ui.packageCatalog.publish'
  const disabled = mutation.busy || mutation.needsRefresh
  const complete = (updated: AdminPackageDetail) => {
    setIntent(null)
    onChanged(updated)
    if (intent) window.requestAnimationFrame(() => statusRef.current?.focus({ preventScroll: true }))
  }
  const metadataDirty = pack.name !== name.trim() || (pack.internalDescription ?? '') !== description.trim()

  return (
    <main className="admin-page package-admin">
      <PageHeader title={pack.name} action={<ButtonLink to={adminPackagesPath} variant="secondary">{t('ui.packageCatalog.title')}</ButtonLink>} />
      <div className="package-admin__status" ref={statusRef} tabIndex={-1}>
        <PackageStatus pack={pack} />
        {pack.currentVersion ? <span>{t('ui.packageCatalog.currentVersion', { version: pack.currentVersion.version })}</span> : null}
      </div>
      {!intent && mutation.error ? <StatusMessage tone="danger">{mutation.error}</StatusMessage> : null}
      {mutation.needsRefresh ? <p><Button type="button" variant="secondary" onClick={refresh}>{t('ui.content.retry')}</Button></p> : null}
      <div className="package-admin__editor">
        <div className="package-stack">
          {!pack.isArchived ? (
            <form className="form-card" onSubmit={event => {
              event.preventDefault()
              if (name.trim() && metadataDirty) void mutation.run(
                () => packageCatalogApi.updateMetadata(pack.id, pack.revision, name.trim(), description.trim()), complete,
              )
            }}>
              <h2>{t('ui.packageCatalog.metadata')}</h2>
              <TextField label={t('ui.packageCatalog.name')} required maxLength={nameMaxLength} disabled={disabled} value={name} onChange={event => setName(event.target.value)} />
              <TextareaField label={t('ui.packageCatalog.internalDescription')} rows={3} maxLength={descriptionMaxLength} disabled={disabled} value={description} onChange={event => setDescription(event.target.value)} />
              <div><Button type="submit" variant="secondary" disabled={disabled || !metadataDirty || !name.trim()}>{t('ui.packageCatalog.save')}</Button></div>
            </form>
          ) : pack.internalDescription ? <p className="package-muted">{pack.internalDescription}</p> : null}
          {!pack.isArchived ? (
            <section className="form-card">
              <h2>{t('ui.packageCatalog.draft')}</h2>
              <PackageModuleEditor value={modules} onChange={setModules} disabled={disabled} />
              <TextField label={t('ui.packageCatalog.monthlyPrice')} type="number" min="0.01" max={maxPriceEntry} step="0.01"
                value={price} onChange={event => setPrice(event.target.value)} disabled={disabled}
                onBlur={() => { if (price.trim() === '' && savedPrice !== null) setPrice(String(savedPrice)) }}
                error={monthlyPrice === undefined ? t('ui.packageCatalog.invalidMonthlyPrice') : undefined} />
              <div>
                <h2>{t('ui.packageCatalog.versionChanges')}</h2>
                <PackageVersionDiff previous={baseModules} next={modules} />
              </div>
              <div className="form-actions">
                <Button type="button" variant="secondary" disabled={disabled || !dirty || monthlyPrice === undefined}
                  onClick={() => void mutation.run(() => packageCatalogApi.saveDraft(pack.id, pack.revision, modules, monthlyPrice ?? undefined), updated => {
                    setPrice(String(updated.draftMonthlyPrice ?? ''))
                    complete(updated)
                  })}>
                  {t('ui.packageCatalog.saveDraft')}
                </Button>
                {!pack.isComingSoon ? <Button type="button" disabled={disabled || dirty || monthlyPrice === undefined || savedPrice === null}
                  onClick={() => { mutation.clearError(); setIntent('publish') }}>
                  {t('ui.packageCatalog.reviewPublication')}
                </Button> : null}
              </div>
              {!pack.isComingSoon && savedPrice === null ? <p className="package-muted">{t('ui.packageCatalog.savePriceBeforePublication')}</p> : null}
            </section>
          ) : null}
        </div>
        <div className="package-stack">
          <section className="package-admin__section">
            <h2>{t('ui.packageCatalog.baseFeatures')}</h2>
            <PackageFeatureList base />
          </section>
          <section className="package-admin__section">
            <h2>{t('ui.packageCatalog.history')}</h2>
            {pack.versions.length ? pack.versions.map(version => (
              <details key={version.id} className="package-admin__history">
                <summary>
                  {t('ui.packageCatalog.version', { version: version.version })}
                  <time dateTime={version.publishedAt}>{formatDateInBaku(version.publishedAt)}</time>
                </summary>
                <PackageFeatureList modules={version.modules} />
                {isMonthlyPrice(version.monthlyPrice) ? <p>{t('ui.packageCatalog.monthlyPriceValue', { amount: formatPackageMoney(version.monthlyPrice) })}</p>
                  : <p className="package-muted">{t('ui.packageCatalog.unpricedVersion')}</p>}
              </details>
            )) : <p className="package-muted">{t('ui.packageCatalog.noVersions')}</p>}
          </section>
          {!pack.isArchived ? (
            <div>
              <Button type="button" variant="secondary" disabled={disabled}
                onClick={() => { mutation.clearError(); setIntent('archive') }}>
                <Archive aria-hidden="true" size={17} />{t('ui.packageCatalog.archive')}
              </Button>
            </div>
          ) : null}
        </div>
      </div>
      {intent ? (
        <PackageCatalogConfirmation title={t(title)} danger={intent === 'archive'} busy={mutation.busy} error={mutation.error}
          blocked={mutation.needsRefresh} onClose={() => setIntent(null)}
          onConfirm={() => {
            const operation = intent === 'archive' ? packageCatalogApi.archive : packageCatalogApi.publish
            void mutation.run(() => operation(pack.id, pack.revision), complete)
          }}>
          <p>{t(intent === 'archive' ? 'ui.packageCatalog.archiveEffect' : 'ui.packageCatalog.publishEffect')}</p>
          {intent === 'publish' && savedPrice !== null ? <>
            <p>{t('ui.packageCatalog.monthlyPriceValue', { amount: formatPackageMoney(savedPrice) })}</p>
            <PackageVersionDiff previous={baseModules} next={modules} />
          </> : null}
        </PackageCatalogConfirmation>
      ) : null}
    </main>
  )
}

function PackageDetails({ id }: { id: number }) {
  const { t } = useTranslation()
  const [reload, setReload] = useState(0)
  const [updated, setUpdated] = useState<AdminPackageDetail | null>(null)
  const refresh = () => { setUpdated(null); setReload(value => value + 1) }
  const { data, isLoading, error, hasData } = useKeyedAsyncData<AdminPackageDetail | null>(
    signal => packageCatalogApi.get(id, signal), null, `${id}:${reload}`, [],
  )
  if (!hasData || error || !data) {
    return <main className="admin-page package-admin">
      <PageHeader title={t('ui.packageCatalog.title')} action={<ButtonLink to={adminPackagesPath} variant="secondary">{t('ui.packageCatalog.back')}</ButtonLink>} />
      <PackageLoadState loading={isLoading || (!hasData && !error)} retry={refresh} />
    </main>
  }
  return <PackageEditor key={`${id}:${reload}`} pack={updated ?? data} refresh={refresh} onChanged={setUpdated} />
}

export function PackageCatalogPage({ create = false }: { create?: boolean }) {
  const { packageId } = useParams()
  if (create) return <CreatePackage />
  if (!packageId) return <PackageList />
  const id = Number(packageId)
  if (!Number.isSafeInteger(id) || id <= 0 || String(id) !== packageId) return <Navigate to={adminPackagesPath} replace />
  return <PackageDetails key={id} id={id} />
}
