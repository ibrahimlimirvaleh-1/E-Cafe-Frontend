import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { baseFeatureKeys, packageModuleKeys } from './packageCatalog'
import type { PackageModule } from './PackageModule'

export function PackageFeatureList({ modules, base = false }: { modules?: readonly PackageModule[]; base?: boolean }) {
  const { t } = useTranslation()
  const keys: readonly string[] = base ? baseFeatureKeys : (modules ?? []).map(module => packageModuleKeys[module])
  if (!keys.length) return <p className="package-muted">{t('ui.packageCatalog.baseOnly')}</p>
  return (
    <ul className="package-feature-list">
      {keys.map(key => <li key={key}><Check size={16} aria-hidden="true" /><span>{t(key)}</span></li>)}
    </ul>
  )
}
