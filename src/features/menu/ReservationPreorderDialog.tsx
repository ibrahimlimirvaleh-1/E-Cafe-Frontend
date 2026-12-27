import type { ReservationPreorderDialogProps } from './types/ReservationPreorderDialogProps'
import { i18n } from '../../shared/i18n/i18n'
import { BookOpen, CalendarCheck2, WalletCards, X } from 'lucide-react'
import { Button } from '../../shared/ui/Button'
import { useBookingReviewDialog } from './useBookingReviewDialog'

export function ReservationPreorderDialog({
  isOpen,
  isSubmitting = false,
  onCancel,
  onSkip,
  onChooseProducts,
  depositAmount,
  summary,
  limitedSeatingMessage,
  acceptsLimitedSeating = false,
  onAcceptLimitedSeating,
}: ReservationPreorderDialogProps) {
  const dialog = useBookingReviewDialog(isOpen)
  if (!isOpen) return null

  return (
      <dialog
        aria-labelledby="reservation-preorder-title"
        className="reservation-preorder-dialog"
        ref={dialog}
        onCancel={event => { event.preventDefault(); if (!isSubmitting) onCancel() }}
      >
        <header className="reservation-preorder-dialog-header">
          <div className="reservation-preorder-dialog-icon">
            {depositAmount && depositAmount > 0 ? <WalletCards size={23} /> : <CalendarCheck2 size={23} />}
          </div>
          <button aria-label={i18n.t('ui.features.menu.reservation_preorder_dialog.bagla_c1cf91')} className="reservation-preorder-close" disabled={isSubmitting} onClick={onCancel} type="button">
            <X size={20} />
          </button>
        </header>
        <div className="reservation-preorder-dialog-body">
          <h2 id="reservation-preorder-title">{i18n.t('ui.bookingJourney.reviewBooking')}</h2>
          {summary}
          {depositAmount && depositAmount > 0 ? (
            <p className="reservation-booking-optional">{i18n.t('ui.features.menu.reservation_preorder_dialog.restoran_odenis_melumatlarini_gonderdi_825dd8')}</p>
          ) : null}
          {onChooseProducts ? <p className="reservation-booking-optional">{i18n.t('ui.reservationCreate.optional')}</p> : null}
          {limitedSeatingMessage ? (
            <label className="reservation-limited-seating-confirmation">
              <input
                checked={acceptsLimitedSeating}
                onChange={(event) => onAcceptLimitedSeating?.(event.target.checked)}
                type="checkbox"
              />
              <span>{limitedSeatingMessage}</span>
            </label>
          ) : null}
        </div>
        <footer className="reservation-preorder-dialog-actions">
          <Button type="button" variant="ghost" disabled={isSubmitting} onClick={onCancel}>{i18n.t('ui.bookingJourney.changeTable')}</Button>
          {onChooseProducts ? <Button variant="secondary" disabled={isSubmitting || Boolean(limitedSeatingMessage && !acceptsLimitedSeating)} onClick={onChooseProducts} type="button"><BookOpen size={17} />{i18n.t('ui.reservationCreate.chooseProducts')}</Button> : null}
          <Button className="reservation-preorder-option reservation-preorder-option-primary" disabled={isSubmitting || Boolean(limitedSeatingMessage && !acceptsLimitedSeating)} onClick={onSkip} type="button">
            {isSubmitting ?i18n.t('ui.features.menu.reservation_preorder_dialog.rezervasiya_yaradilir_b4b84c') :i18n.t('ui.preselection.reserveAction')}
          </Button>
        </footer>
      </dialog>
  )
}
