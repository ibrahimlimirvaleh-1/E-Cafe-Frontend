import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { packageModuleDiff, packageModuleKeys } from './packageCatalog'
import type { PackageModule } from './PackageModule'

export function PackageVersionDiff({ previous, next }: {
  previous: readonly PackageModule[]
  next: readonly PackageModule[]
}) {
  const { t } = useTranslation()
  const { added, removed } = packageModuleDiff(previous, next)
  if (!added.length && !removed.length) return <p className="package-muted">{t('ui.packageCatalog.noModuleChanges')}</p>
  const groups = [
    { label: 'ui.packageCatalog.modulesAdded', modules: added, Icon: Plus, state: 'added' },
    { label: 'ui.packageCatalog.modulesRemoved', modules: removed, Icon: Minus, state: 'removed' },
  ] as const
  return (
    <div className="package-diff">
      {groups.map(({ label, modules, Icon, state }) => (
        <div key={state} className="package-diff__group" data-change={state}>
          <h3>{t(label)}</h3>
          {modules.length ? (
            <ul className="package-feature-list">
              {modules.map(module => <li key={module}><Icon aria-hidden="true" size={16} /><span>{t(packageModuleKeys[module])}</span></li>)}
            </ul>
          ) : <p className="package-muted">{t('ui.packageCatalog.none')}</p>}
        </div>
      ))}
    </div>
  )
}
