import { lazy, Suspense, useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import { useBookingReviewDialog } from '../menu/useBookingReviewDialog'
import './reservation-product-dialog.css'

const Selection = lazy(() => import('./ReservationInitialSelectionPage').then(module => ({ default: module.ReservationInitialSelectionPage })))

export function ReservationProductDialog({ tableId, onClose }: { tableId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const title = useId()
  const dialog = useBookingReviewDialog(true)

  return createPortal(
    <dialog ref={dialog} className="reservation-product-dialog" aria-labelledby={title} onCancel={event => { event.preventDefault(); onClose() }}>
      <header>
        <h2 id={title}>{t('ui.reservationCreate.title')}</h2>
        <button className="ui-button ui-button-ghost" type="button" aria-label={t('ui.feedback.closeDialog')} onClick={onClose}><X size={20} aria-hidden="true" /></button>
      </header>
      <div className="reservation-product-dialog-content">
        <Suspense fallback={<p role="status">{t('ui.reservationCreate.loading')}</p>}>
          <Selection bookingTableId={tableId} onClose={onClose} />
        </Suspense>
      </div>
    </dialog>,
    document.body,
  )
}
