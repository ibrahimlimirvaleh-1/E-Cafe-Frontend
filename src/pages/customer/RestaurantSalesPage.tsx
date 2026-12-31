import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useHref } from 'react-router-dom'
import { PublicPackageQr } from '../../features/packageCatalog/PublicPackageQr'
import { publicPackagesPath } from '../../features/packageCatalog/packageCatalog'
import { ButtonLink } from '../../shared/ui/Button'
import './restaurant-sales.css'

export function RestaurantSalesPage() {
  const { t } = useTranslation()
  const catalogHref = useHref(publicPackagesPath)
  const catalogUrl = new URL(catalogHref, window.location.href).href

  return (
    <main className="restaurant-sales">
      <Link className="restaurant-sales__back" to="/"><ArrowLeft size={16} aria-hidden="true" />{t('ui.nav.restaurants')}</Link>
      <section className="restaurant-sales__hero" aria-labelledby="restaurant-sales-title">
        <div className="restaurant-sales__content">
          <p className="restaurant-sales__eyebrow">{t('ui.restaurantSales.forRestaurants')}</p>
          <h1 id="restaurant-sales-title">{t('ui.restaurantSales.title')}</h1>
          <p className="restaurant-sales__intro">{t('ui.restaurantSales.intro')}</p>
          <div className="restaurant-sales__actions">
            <ButtonLink className="restaurant-sales__cta" to={publicPackagesPath}>
              {t('ui.restaurantSales.browsePackages')}<ArrowRight size={17} aria-hidden="true" />
            </ButtonLink>
            <figure className="restaurant-sales__scan">
              <PublicPackageQr url={catalogUrl} label={t('ui.restaurantSales.qrLabel')} />
              <figcaption>{t('ui.restaurantSales.scan')}</figcaption>
            </figure>
          </div>
        </div>
        <img className="restaurant-sales__photo" src="/package-restaurant.webp" width="1120" height="747" alt="" fetchPriority="high" />
      </section>
    </main>
  )
}
