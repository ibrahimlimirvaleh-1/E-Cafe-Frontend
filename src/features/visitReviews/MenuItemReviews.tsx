import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { MessageSquare } from 'lucide-react'
import { Button } from '../../shared/ui/Button'
import { ReviewDialog } from '../restaurantReviews/ReviewDialog'
import { PublicVisitReviews } from './PublicVisitReviews'

export function MenuItemReviews({ restaurantId, itemId, itemName, restaurantName }: {
  restaurantId: string; itemId: string; itemName: string; restaurantName?: string
}) {
  const { t } = useTranslation(), [open, setOpen] = useState(false)
  const valid = (id: string) => /^[1-9]\d*$/.test(id) && Number(id) <= 2147483647
  if (!valid(restaurantId) || !valid(itemId)) return null
  return <>
    <Button type="button" variant="ghost" className="visit-review-item-link"
      aria-label={t('ui.visitReviews.itemReviews', { item: itemName })} onClick={() => setOpen(true)}>
      <MessageSquare size={16} aria-hidden="true" />{t('ui.visitReviews.food')}
    </Button>
    {open ? <ReviewDialog title={itemName} context={restaurantName || t('ui.visitReviews.food')} busy={false} onClose={() => setOpen(false)}>
      <PublicVisitReviews restaurantId={Number(restaurantId)} itemId={Number(itemId)} />
    </ReviewDialog> : null}
  </>
}
