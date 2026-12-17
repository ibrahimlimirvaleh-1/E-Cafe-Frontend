import { Heart, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { ReviewStars } from './ReviewStars'
import { formatDateInBaku } from '../../shared/lib/dateFormatting'

export function ReviewCard({ authorName, rating, text, createdAt, edited, likeCount, liked, onLike, likeDisabled = false, likeLabel, reactionBusy = false, reply, children }: {
  authorName: string; rating: number; text: string | null; createdAt: string; edited: boolean
  likeCount: number; liked: boolean; onLike?: () => void; likeDisabled?: boolean; likeLabel?: string; reactionBusy?: boolean
  reply?: { text: string; edited: boolean } | null; children?: ReactNode
}) {
  const { t } = useTranslation()
  const date = formatDateInBaku(createdAt)
  const reactionLabel = `${likeLabel || t(liked ? 'ui.restaurantReviews.unlike' : 'ui.restaurantReviews.like')}; ${t('ui.restaurantReviews.likes', { count: likeCount })}`
  return <article className="review-entry">
    <header className="review-entry-heading">
      <span className="review-author-initial" aria-hidden="true">{Array.from(authorName.trim())[0] || '?'}</span>
      <div><strong>{authorName}</strong><p><time dateTime={createdAt}>{date}</time>{edited ? <span> · {t('ui.restaurantReviews.edited')}</span> : null}</p></div>
      <ReviewStars rating={rating} />
    </header>
    {text ? <p className="review-entry-text">{text}</p> : <p className="reviews-muted">{t('ui.restaurantReviews.starsOnly')}</p>}
    <div className="review-entry-actions">{onLike ? <button type="button" className="review-like" onClick={onLike} disabled={likeDisabled || reactionBusy} aria-busy={reactionBusy} aria-pressed={liked} aria-label={reactionLabel} title={likeLabel}>
      <Heart size={16} aria-hidden="true" fill={liked ? 'currentColor' : 'none'} /><span>{likeCount}</span>
    </button> : <span className="review-like-count" aria-label={t('ui.restaurantReviews.likes', { count: likeCount })}><Heart size={16} aria-hidden="true" />{likeCount}</span>}</div>
    {reply ? <div className="review-restaurant-reply"><strong><Store size={14} aria-hidden="true" />{t('ui.restaurantReviews.replyTitle')}{reply.edited ? ` · ${t('ui.restaurantReviews.edited')}` : ''}</strong><p>{reply.text}</p></div> : null}
    {children}
  </article>
}
