import type { ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useReviewScope } from './useReviewScope'
import { useAuth } from '../../shared/auth/AuthContext'

export function ReviewAccessGuard({ mode, children }: { mode: 'manager' | 'admin'; children: ReactNode }) {
  const { restaurantId = '1' } = useParams(), { t } = useTranslation(), auth = useAuth()
  const valid = /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647
  const scope = useReviewScope(valid ? Number(restaurantId) : 0, mode)
  if (!auth.isAuthReady || !auth.isProfileVerified) return <p className="online-only" role="status">{t('ui.restaurantReviews.loading')}</p>
  return scope && valid ? <>{children}</> : <p className="online-only" role="alert">{t('ui.restaurantReviews.denied')}</p>
}
