import { useTranslation } from 'react-i18next'
import { changePackageModule, packageModuleDependencies, packageModuleKeys, packageModules } from './packageCatalog'
import type { PackageModule } from './PackageModule'

export function PackageModuleEditor({ value, onChange, disabled }: {
  value: PackageModule[]
  onChange: (value: PackageModule[]) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <fieldset className="package-module-editor" disabled={disabled}>
      <legend>{t('ui.packageCatalog.modules')}</legend>
      {packageModules.map(module => {
        const required = packageModuleDependencies[module]
        return (
          <label key={module}>
            <input type="checkbox" checked={value.includes(module)} disabled={Boolean(required && !value.includes(required))}
              onChange={event => onChange(changePackageModule(value, module, event.target.checked))} />
            <span>
              {t(packageModuleKeys[module])}
              {required ? <small>{t('ui.packageCatalog.moduleRequires', { module: t(packageModuleKeys[required]) })}</small> : null}
            </span>
          </label>
        )
      })}
    </fieldset>
  )
}
