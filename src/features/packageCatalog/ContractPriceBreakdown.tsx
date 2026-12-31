import { useTranslation } from 'react-i18next'
import type { ContractPricing } from './ContractPricing'
import { formatPackageMoney } from './packageMoney'

export function ContractPriceBreakdown({ pricing }: { pricing: ContractPricing }) {
  const { t } = useTranslation()
  return (
    <>
      <div><dt>{t('ui.packageCatalog.monthlyPrice')}</dt><dd>{formatPackageMoney(pricing.monthlyPrice)}</dd></div>
      <div><dt>{t('ui.packageCatalog.packageFee')}</dt><dd>{formatPackageMoney(pricing.packageFee)}</dd></div>
      <div><dt>{t('ui.packageCatalog.captureFee')}</dt><dd>{formatPackageMoney(pricing.panoramaCaptureFee)}</dd></div>
    </>
  )
}
