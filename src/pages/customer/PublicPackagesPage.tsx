import { Check, ChevronDown, Minus, MoveLeft } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { PackageFeatureList } from '../../features/packageCatalog/PackageFeatureList'
import { packageModuleKeys, packageModules } from '../../features/packageCatalog/packageCatalog'
import { packageCatalogApi } from '../../features/packageCatalog/packageCatalogApi'
import { formatPackageMoney, isMonthlyPrice } from '../../features/packageCatalog/packageMoney'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import '../../features/packageCatalog/package-catalog.css'

export function PublicPackagesPage() {
  const { t } = useTranslation()
  const heading = useId()
  const [reload, setReload] = useState(0)
  const { data: packages, error, isLoading } = useAsyncData(packageCatalogApi.listPublished, [], [reload])
  const shownModules = packageModules.filter(module => packages.some(pack => pack.currentVersion.modules.includes(module)))

  return (
    <main className="public-packages">
      <header className="public-packages__hero">
        <div className="public-packages__width">
          <Link to="/"><MoveLeft aria-hidden="true" size={17} />{t('ui.nav.restaurants')}</Link>
          <h1>{t('ui.packageCatalog.forRestaurants')}</h1>
        </div>
      </header>
      <div className="public-packages__width public-packages__content">
        <section className="public-packages__base" aria-labelledby={heading}>
          <h2 id={heading}>{t('ui.packageCatalog.includedInEveryPackage')}</h2>
          <PackageFeatureList base />
        </section>
        {isLoading ? <StatusMessage tone="info">{t('ui.packageCatalog.loading')}</StatusMessage>
          : error ? (
            <div className="package-stack">
              <StatusMessage tone="danger">{t('ui.packageCatalog.readFailed')}</StatusMessage>
              <Button type="button" variant="secondary" onClick={() => setReload(value => value + 1)}>{t('ui.content.retry')}</Button>
            </div>
          ) : !packages.length ? <StatusMessage tone="info">{t('ui.packageCatalog.noPublished')}</StatusMessage>
            : (
              <>
                <div className="public-packages__offers">
                  {packages.map(pack => (
                    <article className="public-packages__offer" key={pack.id}>
                      <h2>{pack.name}</h2>
                      {isMonthlyPrice(pack.currentVersion.monthlyPrice) ? <p>{t('ui.packageCatalog.monthlyPriceValue', { amount: formatPackageMoney(pack.currentVersion.monthlyPrice) })}</p> : null}
                      <PackageFeatureList modules={pack.currentVersion.modules} />
                    </article>
                  ))}
                </div>
                {packages.length > 1 && shownModules.length ? (
                  <details className="public-packages__compare">
                    <summary>{t('ui.packageCatalog.compare')}<ChevronDown aria-hidden="true" size={18} /></summary>
                    <dl>
                      {shownModules.map(module => (
                        <div key={module}>
                          <dt>{t(packageModuleKeys[module])}</dt>
                          <dd>
                            <ul>
                              {packages.map(pack => {
                                const included = pack.currentVersion.modules.includes(module)
                                const Icon = included ? Check : Minus
                                return (
                                  <li key={pack.id} data-included={included}>
                                    <Icon aria-hidden="true" size={16} />
                                    <span>{pack.name}<span className="public-packages__sr-only">: {t(included ? 'ui.packageCatalog.included' : 'ui.packageCatalog.notIncluded')}</span></span>
                                  </li>
                                )
                              })}
                            </ul>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                ) : null}
              </>
            )}
      </div>
    </main>
  )
}
