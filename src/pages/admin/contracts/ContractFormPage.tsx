import { i18n } from '../../../shared/i18n/i18n'
import type { FormEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ContractSummary } from '../../../features/packageCatalog/ContractSummary'
import type { ContractQuoteRequest } from '../../../features/packageCatalog/ContractQuoteRequest'
import { packageAddOnKeys, packageModuleKeys } from '../../../features/packageCatalog/packageCatalog'
import { packageCatalogApi } from '../../../features/packageCatalog/packageCatalogApi'
import { formatPackageMoney, isMonthlyPrice, maxPriceEntry, parsePriceEntry } from '../../../features/packageCatalog/packageMoney'
import { useContractQuote } from '../../../features/packageCatalog/useContractQuote'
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

function isUnavailableVersion(error: unknown) {
  return error instanceof ApiError &&
    ['PackageVersionUnavailable', 'PackageChanged', 'PackageMonthlyPriceRequired'].includes(String(error.code))
}

export function ContractFormPage() {
  const { contractId = '' } = useParams()
  const { scopeRevision } = useAuth()
  return <ContractForm key={`${contractId}:${scopeRevision}`} contractId={contractId} />
}

function ContractForm({ contractId }: { contractId: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, scopeRevision, isCurrentSession } = useAuth()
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
  const [quoteRevision, setQuoteRevision] = useState(0)
  const [captureFee, setCaptureFee] = useState('')
  const refreshQuote = () => setQuoteRevision(value => value + 1)
  const [addOns, setAddOns] = useState({ floorPlanIncluded: false, panoramaAgreed: false })
  const { data: packages, error: packageError, isLoading: packagesLoading } = useAsyncData(
    packageCatalogApi.listPublished, [], [reloadPackages], canManageContracts && !isEditMode,
  )
  const packageOptions = useMemo(() => packageError || packagesLoading ? [] :
    packages.filter(pack => isMonthlyPrice(pack.currentVersion.monthlyPrice)), [packages, packageError, packagesLoading])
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

  const editContract = isEditMode && record?.contract?.id === contractId ? record.contract : undefined
  const selectedRestaurantId = isEditMode ? editContract?.restaurantId ?? '' : restaurantId || firstRestaurantId
  const canEditContract = canManageContracts && (!isEditMode || editContract?.status === 'Draft' || editContract?.status === 'PendingSignature')
  const legacyEdit = Boolean(editContract && editContract.pricing === null && !isMonthlyPrice(editContract.package?.monthlyPrice))
  const pricedEdit = editContract?.pricing
  const panoramaAgreed = isEditMode ? editContract?.panoramaAgreed === true : addOns.panoramaAgreed
  const fee = panoramaAgreed ? parsePriceEntry(captureFee, true) : null
  const version = isEditMode ? editContract?.package?.versionId : selectedPackage?.currentVersion.id
  const monthlyPrice = isEditMode ? pricedEdit?.monthlyPrice : selectedPackage?.currentVersion.monthlyPrice
  const quoteRequest = useMemo<ContractQuoteRequest | null>(() => {
    if (!canEditContract || !selectedRestaurantId || !startDate || !endDate || endDate <= startDate ||
      !version || !isMonthlyPrice(monthlyPrice) || fee === undefined || (isEditMode && !pricedEdit)) return null
    return {
      packageVersionId: version, startDate: `${startDate}T00:00:00Z`, endDate: `${endDate}T00:00:00Z`, panoramaAgreed,
      ...(fee === null ? {} : { panoramaCaptureFee: fee }),
      ...(isEditMode ? { contractId: Number(contractId) } : {}),
    }
  }, [canEditContract, selectedRestaurantId, startDate, endDate, version, monthlyPrice, fee, isEditMode, pricedEdit, panoramaAgreed, contractId])
  const quote = useContractQuote(selectedRestaurantId, quoteRequest, monthlyPrice ?? undefined, quoteRevision)
  const quoteVersionUnavailable = !isEditMode && isUnavailableVersion(quote.error)

  useEffect(() => {
    if (!quoteVersionUnavailable || !selectedPackage) return
    setRejectedPackageId(selectedPackage.id)
    setVersionId('')
    setReloadPackages(value => value + 1)
  }, [quoteVersionUnavailable, selectedPackage])

  const addOnLabels = (Object.keys(packageAddOnKeys) as (keyof typeof packageAddOnKeys)[]).filter(addOn =>
    isEditMode ? editContract?.[addOn] === true : addOns[addOn]).map(addOn => t(packageAddOnKeys[addOn]))
  const summaryVersion = isEditMode ? editContract?.package : selectedPackage && { ...selectedPackage.currentVersion, name: selectedPackage.name }
  const hasFreshPricing = Boolean(quote.pricing && quoteRequest)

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

    if (legacyEdit && (!amount || !Number.isFinite(Number(amount)) || Number(amount) <= 0)) {
      setError('Müqavilə məbləği sıfırdan böyük olmalıdır.')
      setErrorDetails([])
      return
    }
    if (!legacyEdit && (!quoteRequest || !quote.pricing)) {
      setError(t('ui.packageCatalog.quoteRequired'))
      return
    }

    const request = {
      startDate: quoteRequest?.startDate ?? toApiDate(startDate) ?? `${todayInputValue()}T00:00:00Z`,
      endDate: quoteRequest?.endDate ?? toApiDate(endDate),
      amount: quote.pricing?.total ?? Number(amount),
      ...(quote.pricing && quoteRequest ? {
        expectedTotal: quote.pricing.total, packageVersionId: quoteRequest.packageVersionId, panoramaAgreed: quoteRequest.panoramaAgreed,
        panoramaCaptureFee: quoteRequest.panoramaCaptureFee,
      } : {}),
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
      if (selectedPackage && isUnavailableVersion(err)) {
        setRejectedPackageId(selectedPackage.id)
        setVersionId('')
        setReloadPackages(value => value + 1)
        return
      }
      if (!legacyEdit && err instanceof ApiError && err.code === 'ContractPricingChanged') {
        setError(t('ui.packageCatalog.quoteChanged'))
        refreshQuote()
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
          disabled={isEditMode || isSubmitting || isLoading || restaurants.length === 0}
          emptyOption={null}
          label={i18n.t('ui.pages.admin.contracts.contract_form_page.restoran_c4df56')}
          onChange={value => { setRestaurantId(value); refreshQuote() }}
          restaurants={restaurants}
          value={selectedRestaurantId}
        />

        {!isEditMode ? (
          <>
            <SelectField label={t('ui.packageCatalog.package')} aria-label={t('ui.packageCatalog.package')} value={selectedPackage ? versionId : ''}
              disabled={isSubmitting || !packageOptions.length} onChange={event => {
                setVersionId(event.target.value)
                refreshQuote()
                setRejectedPackageId(null)
                setError('')
                setErrorDetails([])
              }}>
              <option value="">{t('ui.packageCatalog.selectVersion')}</option>
              {packageOptions.map(pack => <option key={pack.id} value={pack.currentVersion.id}>
                {t('ui.packageCatalog.namedVersion', { name: pack.name, version: pack.currentVersion.version })} · {formatPackageMoney(pack.currentVersion.monthlyPrice!)}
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
                : !packageOptions.length ? <StatusMessage tone="info" dismissible={false}>{t('ui.packageCatalog.noPricedPackages')}</StatusMessage> : null}
          </>
        ) : null}

        <div className="form-row">
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.baslama_tarixi_0b7c63')} disabled={isSubmitting}
            onChange={event => { setStartDate(event.target.value); refreshQuote() }} type="date" value={startDate} />
          <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.bitme_tarixi_5ab26f')} disabled={isSubmitting}
            onChange={event => { setEndDate(event.target.value); refreshQuote() }} type="date" value={endDate}
            error={!legacyEdit && startDate && endDate && endDate <= startDate ? t('ui.packageCatalog.endAfterStart') : undefined} />
        </div>

        <div className="form-row">
          {legacyEdit ? <TextField label={i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_meblegi_e04723')} min="0.01" onChange={(event) => setAmount(event.target.value)} step="0.01" type="number" value={amount} /> : null}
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
          <fieldset className="package-contract-add-ons" disabled={isSubmitting}>
              <legend>{t('ui.packageCatalog.addOns')}</legend>
              {Object.entries(packageAddOnKeys).map(([field, key]) => {
                const addOn = field as keyof typeof packageAddOnKeys
                return <label key={addOn}><input type="checkbox" checked={addOns[addOn]}
                  onChange={event => {
                    const checked = event.target.checked
                    setAddOns(value => ({ ...value, [addOn]: checked }))
                    if (addOn === 'panoramaAgreed') {
                      if (!checked) setCaptureFee('')
                      refreshQuote()
                    }
                  }} />{t(key)}</label>
              })}
            </fieldset>
        ) : null}
        {panoramaAgreed && !legacyEdit ? (
          <TextField label={t('ui.packageCatalog.captureFee')} type="number" min="0" max={maxPriceEntry} step="0.01"
            value={captureFee} disabled={isSubmitting} onChange={event => { setCaptureFee(event.target.value); refreshQuote() }}
            placeholder={pricedEdit ? String(pricedEdit.panoramaCaptureFee) : undefined}
            error={fee === undefined ? t('ui.packageCatalog.invalidCaptureFee') : undefined} />
        ) : null}
        <div aria-live="polite" aria-busy={quote.isLoading}>
          {quote.isLoading ? <p>{t('ui.packageCatalog.quoteLoading')}</p> : null}
          {editContract && !legacyEdit && (!pricedEdit || !version) ?
            <StatusMessage tone="danger" dismissible={false}>{t('ui.packageCatalog.invalidQuote')}</StatusMessage> : null}
          {quote.error && !quoteVersionUnavailable ? <>
            <StatusMessage tone="danger" dismissible={false}>{quote.error.message}</StatusMessage>
            <Button type="button" variant="secondary" disabled={isSubmitting} onClick={refreshQuote}>{t('ui.content.retry')}</Button>
          </> : null}
          {!legacyEdit ? <ContractSummary startDate={startDate} endDate={endDate} amount={quote.pricing?.total ?? null}
            pricing={quote.pricing}
            packageVersion={summaryVersion ? {
              name: summaryVersion.name, version: summaryVersion.version, modules: summaryVersion.modules.map(module => t(packageModuleKeys[module])),
            } : undefined}
            addOns={addOnLabels}
          /> : null}
        </div>
        <div className="form-actions">
          <Button disabled={!canEditContract || isSubmitting || !selectedRestaurantId || (!legacyEdit && !hasFreshPricing)} type="submit">
            {isSubmitting ?i18n.t('ui.pages.admin.contracts.contract_form_page.saxlanilir_da0933') : isEditMode ?i18n.t('ui.pages.admin.contracts.contract_form_page.yadda_saxla_78db97') :i18n.t('ui.pages.admin.contracts.contract_form_page.muqavile_yarat_8aba1a')}
          </Button>
          <ButtonLink to="/admin/contracts" variant="secondary">{i18n.t('ui.pages.admin.contracts.contract_form_page.legv_et_94727e')}</ButtonLink>
        </div>
      </form>
    </main>
  )
}
