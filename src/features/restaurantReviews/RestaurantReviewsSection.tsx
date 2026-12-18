import { useTranslation } from 'react-i18next'
import { useEffect, useRef } from 'react'
import { useAuth } from '../../shared/auth/AuthContext'
import { useReviewScope } from './useReviewScope'
import { managerReviewAccess } from './reviewAccess'
import { CustomerRestaurantReviews } from './CustomerRestaurantReviews'
import { ReadonlyRestaurantReviews } from './ReadonlyRestaurantReviews'
import type { ReviewSummaryData } from './types/ReviewSummaryData'
import './restaurant-reviews.css'

export function RestaurantReviewsSection({ restaurantId, restaurantName, onSummary }: { restaurantId: number; restaurantName?: string; onSummary?: (summary: ReviewSummaryData | null) => void }) {
  const auth = useAuth(), { t, i18n } = useTranslation(), scope = useReviewScope(restaurantId, 'customer')
  const region = useRef<HTMLElement>(null)
  useEffect(() => { if (window.location.hash === '#restaurant-reviews') region.current?.scrollIntoView({ block: 'start' }) }, [restaurantId])
  const key = `${restaurantId}:${i18n.resolvedLanguage}:${auth.scopeRevision}:${auth.user?.userId}:${auth.user?.roleId}`
  return <section ref={region} className="restaurant-reviews" id="restaurant-reviews" aria-labelledby="restaurant-reviews-title">
    <header className="reviews-heading"><div><h2 id="restaurant-reviews-title">{t('ui.restaurantReviews.title')}</h2><p>{t('ui.restaurantReviews.subtitle')}</p></div></header>
    {scope ? <CustomerRestaurantReviews key={key} restaurantId={restaurantId} restaurantName={restaurantName} scope={scope} onSummary={onSummary} /> : <ReadonlyRestaurantReviews key={key} restaurantId={restaurantId} guest={!auth.user} manager={auth.isProfileVerified && managerReviewAccess(auth.user, restaurantId)} onSummary={onSummary} />}
  </section>
}
