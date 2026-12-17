import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewCard } from './ReviewCard'
import { ReviewsReadState } from './ReviewsReadState'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { PublicReview } from './types/PublicReview'
import type { ReviewReaction } from './types/ReviewReaction'

export function ReviewsList({ data, loading, error, retry, more, reactions, requireReactions = false, like, locked = false }: {
  data: PublicReviewPage | null; loading: boolean; error: boolean; retry: () => void; more: () => void
  reactions?: ReviewReaction[] | null; requireReactions?: boolean; like?: (row: PublicReview) => void; locked?: boolean
}) {
  const { t } = useTranslation()
  if (!data) return <ReviewsReadState state={error ? 'error' : 'loading'} retry={retry} />
  return <section className="reviews-public-list" aria-label={t('ui.restaurantReviews.publicList')} aria-busy={loading}>
    {error ? <ReviewsReadState state="error" retry={retry} /> : null}
    {!data.items.length ? <ReviewsReadState state="empty" /> : data.items.map(row => {
      const reaction = reactions?.find(r => r.reviewId === row.id)
      if (requireReactions && reactions && !reaction) return null
      return <ReviewCard key={row.id} authorName={row.authorName} rating={row.rating} text={row.comment} createdAt={row.createdAt} edited={row.editedAt !== null} likeCount={reaction?.likeCount ?? row.likeCount} liked={reaction?.liked ?? false} reply={row.reply ? { text: row.reply.body, edited: row.reply.isEdited } : null}
        onLike={like ? () => like(row) : undefined} likeDisabled={locked || Boolean(reaction?.isOwn) || requireReactions && !reaction} likeLabel={reaction?.isOwn ? t('ui.restaurantReviews.ownLike') : undefined} />
    })}
    {data.nextBeforeId ? <div className="reviews-more"><Button type="button" variant="secondary" disabled={loading || locked} onClick={more}><ChevronDown size={16} aria-hidden="true" />{t(loading ? 'ui.restaurantReviews.loading' : 'ui.restaurantReviews.more')}</Button></div> : null}
  </section>
}
