import { i18n } from '../../../shared/i18n/i18n'
import type { FormEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ContractSummary } from '../../../features/packageCatalog/ContractSummary'
import { packageAddOnKeys, packageModuleKeys } from '../../../features/packageCatalog/packageCatalog'
import { packageCatalogApi } from '../../../features/packageCatalog/packageCatalogApi'
import { ecafeApi } from '../../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError, type ApiErrorDetail } from '../../../shared/api/httpClient'
import { useAuth } from '../../../shared/auth/AuthContext'
import { RoleIds, isInRole } from '../../../shared/auth/authz'
import { useAsyncData } from '../../../shared/hooks/useAsyncData'
import { Button, ButtonLink } from '../../../shared/ui/Button'
import { SelectField, TextField } from '../../../shared/ui/FormField'
import { PageHeader } from '../../../shared/ui/PageHeader'
import { RestaurantSelectField } from '../../../shared/ui/RestaurantSelectField'
import { StatusMessage } from '../../../shared/ui/StatusMessage'

function todayInputValue() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')

  return `${year}-${month}-${day}`
}

function toInputDate(value?: string | null) {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : date.toISOString().slice(0, 10)
}

function toApiDate(value: string) {
  return value ? `${value}T00:00:00Z` : null
}

export function ContractFormPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, scopeRevision, isCurrentSession } = useAuth()
  const { contractId = '' } = useParams()
  const isEditMode = contractId !== ''
  const canManageContracts = isInRole(user, [RoleIds.PlatformAdmin])
  const { data: restaurants, isLoading } = useAsyncData(() => ecafeApi.restaurants.list(), [])
  const { data: record } = useAsyncData(() => (isEditMode ? ecafeApi.contracts.get(contractId) : Promise.resolve(null)), null, [contractId])
  const firstRestaurantId = useMemo(() => restaurants[0]?.id ?? '', [restaurants])
  const [restaurantId, setRestaurantId] = useState('')
  const [startDate, setStartDate] = useState(todayInputValue())
  const [endDate, setEndDate] = useState('')
  const [amount, setAmount] = useState('')
  const [commissionPercent, setCommissionPercent] = useState('0')
  const [staffSettlementPeriod, setStaffSettlementPeriod] = useState('7')
  const [expiryReminderDaysBefore, setExpiryReminderDaysBefore] = useState('1')
  const [error, setError] = useState('')
  const [errorDetails, setErrorDetails] = useState<ApiErrorDetail[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const submitLock = useRef(false)
  const isMounted = useRef(true)
  const [versionId, setVersionId] = useState('')
  const [rejectedPackageId, setRejectedPackageId] = useState<number | null>(null)
  const [reloadPackages, setReloadPackages] = useState(0)
  const [addOns, setAddOns] = useState({ floorPlanIncluded: false, panoramaAgreed: false })
  const { data: packages, error: packageError, isLoading: packagesLoading } = useAsyncData(
    packageCatalogApi.listPublished, [], [reloadPackages], canManageContracts && !isEditMode,
  )
  const packageOptions = packageError || packagesLoading ? [] : packages
  const selectedPackage = packageOptions.find(pack => String(pack.currentVersion.id) === versionId)
  const updatedPackage = packageOptions.find(pack => pack.id === rejectedPackageId)
  const updatedModules = updatedPackage?.currentVersion.modules.map(module => t(packageModuleKeys[module])).join(', ')

  useEffect(() => {
    isMounted.current = true
    return () => { isMounted.current = false }
  }, [])

  useEffect(() => {
    if (!record?.contract) {
      return
    }

    setRestaurantId(record.contract.restaurantId)
    setStartDate(toInputDate(record.contract.startDate))
    setEndDate(toInputDate(record.contract.endDate))
    setAmount(String(record.contract.amount ?? ''))
    setCommissionPercent(String(record.contract.commissionPercent ?? 0))
    setStaffSettlementPeriod(record.contract.settlementPeriod || '7')
    setExpiryReminderDaysBefore(String(record.contract.expiryReminderDaysBefore ?? 1))
  }, [record])

  const selectedRestaurantId = restaurantId || firstRestaurantId
  const canEditContract = canManageContracts && (!isEditMode || record?.contract?.status === 'Draft' || record?.contract?.status === 'PendingSignature')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitLock.current || !user) return
    const current = () => isMounted.current && isCurrentSession(user.userId, scopeRevision.split(':')[0], user.roleId, user.restaurantId)
    if (!current()) return
    setError('')
    setErrorDetails([])

    if (!canEditContract) {
      setError('Bu statusda olan müqaviləni redaktə etmək olmaz.')
      setErrorDetails([])
      return
    }

    if (!selectedRestaurantId) {
      setError('Müqavilə üçün restoran seçilməlidir.')
      setErrorDetails([])
      return
    }

    if (!isEditMode && !selectedPackage) {
      setError(t('ui.packageCatalog.selectVersion'))
      return
    }

    if (!startDate) {
      setError('Başlama tarixi mütləqdir.')
      setErrorDetails([])
      return
    }

    if (!amount || Number(amount) <= 0) {
      setError('Müqavilə məbləği sıfırdan böyük olmalıdır.')
      setErrorDetails([])
      return
    }

    const request = {
      startDate: toApiDate(startDate) ?? `${todayInputValue()}T00:00:00Z`,
      endDate: toApiDate(endDate),
      amount: Number(amount),
      commissionPercent: commissionPercent === '' ? null : Number(commissionPercent),
      staffSettlementPeriod: staffSettlementPeriod === '' ? null : Number(staffSettlementPeriod),
      expiryReminderDaysBefore: Number(expiryReminderDaysBefore || 1),
      paymentPolicyId: 1,
    }

    submitLock.current = true
    setIsSubmitting(true)
    try {
      if (isEditMode && record?.contract) {
        await ecafeApi.contracts.update(record.contract.restaurantId, record.contract.id, request)
        if (current()) navigate(`/admin/contracts/${record.contract.id}`)
      } else if (selectedPackage) {
        const createdId = await ecafeApi.contracts.create(selectedRestaurantId, {
          ...request,
          packageVersionId: selectedPackage.currentVersion.id,
          ...addOns,
        })
        if (current()) navigate(createdId ? `/admin/contracts/${createdId}` : '/admin/contracts')
      }
    } catch (err) {
      if (!current()) return
      if (selectedPackage && err instanceof ApiError && (err.code === 'PackageVersionUnavailable' || err.code === 'PackageChanged')) {
        setRejectedPackageId(selectedPackage.id)
        setVersionId('')
        setReloadPackages(value => value + 1)
        return
      }
      const feedback = normalizeCaughtApiError(err, 'Müqavilə saxlanılmadı.')
      setError(feedback.message)
      setErrorDetails(feedback.details)
    } finally {
      submitLock.current = false
      if (current()) setIsSubmitting(false)
    }
  }


  if (!canManageContracts) {
    return <Navigate to="/admin/contracts" replace />
  }
  return (
    <main className="admin-page narrow contract-form-page">
      <PageHeader eyebrow={isEditMode ?i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_redaktesi_384b7e') :i18n.t('ui.pages.admin.contracts.contract_form_page.yeni_muqavile_6fdd79')} title={isEditMode ?i18n.t('ui.pages.admin.contracts.contract_form_page.muqavileni_redakte_et_36e93f') :i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_yarat_8aba1a')} />

      <form className="form-card" onSubmit={handleSubmit}>
        <RestaurantSelectField
          disabled={isEditMode || isLoading || restaurants.length === 0}
          emptyOption={null}
          label={i18n.t('ui.pages.admin.contracts.contract_form_page.restoran_c4df56')}
          onChange={setRestaurantId}
          restaurants={restaurants}
          value={selectedRestaurantId}
        />

        {!isEditMode ? (
          <>
            <SelectField label={t('ui.packageCatalog.package')} aria-label={t('ui.packageCatalog.package')} value={selectedPackage ? versionId : ''}
              disabled={isSubmitting || !packageOptions.length} onChange={event => {
                setVersionId(event.target.value)
                setRejectedPackageId(null)
                setError('')
                setErrorDetails([])
              }}>
              <option value="">{t('ui.packageCatalog.selectVersion')}</option>
              {packageOptions.map(pack => <option key={pack.id} value={pack.currentVersion.id}>
                {t('ui.packageCatalog.namedVersion', { name: pack.name, version: pack.currentVersion.version })}
              </option>)}
            </SelectField>
            {rejectedPackageId !== null ? (
              <StatusMessage tone="warning" dismissible={false}>
                {t('ui.packageCatalog.versionUnavailable')}
                {updatedPackage ? <span className="package-contract-version-preview">
                  {t('ui.packageCatalog.namedVersion', { name: updatedPackage.name, version: updatedPackage.currentVersion.version })}
                  {updatedModules ? `: ${updatedModules}` : ''}
                </span> : null}
              </StatusMessage>
            ) : null}
            {packagesLoading ? <StatusMessage tone="info" dismissible={false}>{t('ui.packageCatalog.loading')}</StatusMessage>
              : packageError ? <div>
                <StatusMessage tone="danger" dismissible={false}>{t('ui.packageCatalog.readFailed')}</StatusMessage>
                <Button type="button" variant="secondary" onClick={() => setReloadPackages(value => value + 1)}>{t('ui.content.retry')}</Button>
              </div>
                : !packageOptions.length ? <StatusMessage tone="info" dismissible={false}>{t('ui.packageCatalog.noPublished')}</StatusMessage> : null}
          </>
        ) : null}

        <div className="form-row">
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.baslama_tarixi_0b7c63')} onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.bitme_tarixi_5ab26f')} onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
        </div>

        <div className="form-row">
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_meblegi_e04723')} min="0.01" onChange={(event) => setAmount(event.target.value)} step="0.01" type="number" value={amount} />
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.bitme_xatirlatmasi_e19683')} min="1" max="365" onChange={(event) => setExpiryReminderDaysBefore(event.target.value)} type="number" value={expiryReminderDaysBefore} />
        </div>

        <div className="form-row">
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.komissiya_faizi_b79f66')} min="0" onChange={(event) => setCommissionPercent(event.target.value)} step="0.01" type="number" value={commissionPercent} />
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.hesablasma_dovru_346e68')} min="1" onChange={(event) => setStaffSettlementPeriod(event.target.value)} type="number" value={staffSettlementPeriod} />
        </div>

        {isEditMode && record?.contract?.status === 'PendingSignature' ? (
          <StatusMessage tone="warning">{i18n.t('ui.pages.admin.contracts.contract_form_page.redakteden_sonra_muqavile_yeniden_qara_6277e7')}</StatusMessage>
        ) : null}
        {!canEditContract ? <StatusMessage tone="warning">{i18n.t('ui.pages.admin.contracts.contract_form_page.bu_statusda_olan_muqavileni_redakte_et_684b90')}</StatusMessage> : null}
        {error ? <StatusMessage details={errorDetails} tone="danger">{error}</StatusMessage> : null}

        {!isEditMode ? (
          <>
            <fieldset className="package-contract-add-ons" disabled={isSubmitting}>
              <legend>{t('ui.packageCatalog.addOns')}</legend>
              {Object.entries(packageAddOnKeys).map(([field, key]) => {
                const addOn = field as keyof typeof packageAddOnKeys
                return <label key={addOn}><input type="checkbox" checked={addOns[addOn]}
                  onChange={event => setAddOns(value => ({ ...value, [addOn]: event.target.checked }))} />{t(key)}</label>
              })}
            </fieldset>
            <ContractSummary
              startDate={startDate} endDate={endDate} amount={amount && Number(amount) > 0 ? Number(amount) : null}
              packageVersion={selectedPackage ? {
                name: selectedPackage.name,
                version: selectedPackage.currentVersion.version,
                modules: selectedPackage.currentVersion.modules.map(module => t(packageModuleKeys[module])),
              } : undefined}
              addOns={(Object.keys(packageAddOnKeys) as (keyof typeof packageAddOnKeys)[])
                .filter(addOn => addOns[addOn]).map(addOn => t(packageAddOnKeys[addOn]))}
            />
          </>
        ) : null}
        <div className="form-actions">
          <Button disabled={!canEditContract || isSubmitting || restaurants.length === 0 || (!isEditMode && !selectedPackage)} type="submit">
            {isSubmitting ?i18n.t('ui.pages.admin.contracts.contract_form_page.saxlanilir_da0933') : isEditMode ?i18n.t('ui.pages.admin.contracts.contract_form_page.yadda_saxla_78db97') :i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_yarat_8aba1a')}
          </Button>
          <ButtonLink to="/admin/contracts" variant="secondary">{i18n.t('ui.pages.admin.contracts.contract_form_page.legv_et_94727e')}</ButtonLink>
        </div>
      </form>
    </main>
  )
}
