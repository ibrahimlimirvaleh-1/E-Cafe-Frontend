import { ClipboardList } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { formatDateInBaku } from '../../shared/lib/dateFormatting'
import type { ContractSummaryProps } from './ContractSummaryProps'
import './package-contract.css'

export function ContractSummary({ startDate, endDate, amount, packageVersion, addOns }: ContractSummaryProps) {
  const id = useId()
  const { t } = useTranslation()
  const locale = getIntlLocale(getCurrentLanguage())
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'AZN' })
  const start = startDate ? formatDateInBaku(startDate) : null
  const end = endDate ? formatDateInBaku(endDate) : null
  const missing = '\u2014'

  return (
    <section className="package-contract-summary" aria-labelledby={id}>
      <h2 id={id}><ClipboardList size={19} aria-hidden="true" />{t('ui.packageCatalog.contractSummary')}</h2>
      <dl className="package-contract-summary__facts">
        {packageVersion ? (
          <div>
            <dt>{t('ui.packageCatalog.package')}</dt>
            <dd>
              {t('ui.packageCatalog.namedVersion', { name: packageVersion.name, version: packageVersion.version })}
              {packageVersion.modules.length ? <small>{packageVersion.modules.join(', ')}</small> : null}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{t('ui.packageCatalog.contractTerm')}</dt>
          <dd>{start ? (end ? t('ui.packageCatalog.dateRange', { start, end }) : start) : missing}</dd>
        </div>
        <div>
          <dt>{t('ui.packageCatalog.agreedAmount')}</dt>
          <dd>{amount !== null && Number.isFinite(amount) ? currency.format(amount) : missing}</dd>
        </div>
        {addOns ? (
          <div>
            <dt>{t('ui.packageCatalog.addOns')}</dt>
            <dd>{addOns.length ? addOns.join(', ') : t('ui.packageCatalog.noAddOns')}</dd>
          </div>
        ) : null}
      </dl>
    </section>
  )
}
