import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ReservationSelectionPanel } from '../reservationSelection/ReservationSelectionPanel'
import { useArrivalOfferController } from '../arrivalOffer/useArrivalOfferController'
import { useOrderConversion } from '../orderConversion/useOrderConversion'
import { CustomerOfferPanel } from './CustomerOfferPanel'
import { CustomerOrderResult } from './CustomerOrderResult'
import type { CustomerProductsFlowProps } from './types/CustomerProductsFlowProps'

export function CustomerProductsFlow({ reservation, refreshKey, scope }: CustomerProductsFlowProps) {
  const { t } = useTranslation(), arrival = useArrivalOfferController(scope, 'customer'), conversion = useOrderConversion(scope, 'customer')
  const [archiveOpen, setArchiveOpen] = useState(false), [offerOpen, setOfferOpen] = useState(false)
  const signature = JSON.stringify([refreshKey, reservation.arrivedAt, reservation.seatedAt, reservation.statusId]), previous = useRef(signature)
  const callbacks = useRef({ arrival, conversion }); callbacks.current = { arrival, conversion }
  useEffect(() => { if (previous.current !== signature) { previous.current = signature; callbacks.current.arrival.refresh(); callbacks.current.conversion.refresh() } }, [signature])
  const arrived = Boolean(arrival.context?.arrivalConfirmed || reservation.arrivedAt || reservation.seatedAt)
  const knownOrder = Boolean(conversion.context?.conversion), converted = knownOrder && conversion.phase === 'ready' && !conversion.errorKey && arrival.phase !== 'unknown'
  return <div className={`customer-product-flow${arrived ? ' is-arrived' : ''}${converted ? ' is-converted' : ''}`}>
    <CustomerOrderResult state={conversion} blockedByUnknown={arrival.phase === 'unknown'} />
    <details className={`customer-offer-container${converted ? ' is-secondary' : ''}`} open={!converted || offerOpen} onToggle={event => { if (converted) setOfferOpen(event.currentTarget.open) }}><summary>{t('ui.customerPreselection.acceptedDetails')}</summary>
      <CustomerOfferPanel state={arrival} scope={scope} depositAmount={reservation.depositAmount} timeZone={reservation.timeZone} readOnly={knownOrder} awaitingConversion={conversion.phase === 'ready' && !conversion.errorKey && Boolean(conversion.context && !conversion.context.conversion)} onRefresh={() => { arrival.refresh(); conversion.refresh() }} />
    </details>
    <details className={`customer-selection-archive${arrived ? ' is-secondary' : ''}`} open={!arrived || archiveOpen} onToggle={event => { if (arrived) setArchiveOpen(event.currentTarget.open) }}><summary>{t('ui.customerPreselection.originalSelection')}</summary>
      <ReservationSelectionPanel reservationId={reservation.id} restaurantId={reservation.restaurantId} depositAmount={reservation.depositAmount} viewer="customer" />
    </details>
  </div>
}
