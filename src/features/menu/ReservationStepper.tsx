import type { ReservationStepperProps } from './types/ReservationStepperProps'
import { i18n } from '../../shared/i18n/i18n'
import './reservation-stepper.css'
const steps = ['ui.bookingJourney.stepTime', 'ui.bookingJourney.stepTable', 'ui.bookingJourney.stepReview']

export function ReservationStepper({ activeStep }: ReservationStepperProps) {
  return (
    <ol className="reservation-stepper reservation-stepper--without-menu" aria-label={i18n.t('ui.features.menu.reservation_stepper.rezervasiya_addimlari_474057')}>
      {steps.map((key, index) => {
        const number = index + 1
        const state = number < activeStep ? 'complete' : number === activeStep ? 'active' : 'upcoming'

        return (
          <li
            aria-current={number === activeStep ? 'step' : undefined}
            className={`reservation-step ${state}`}
            data-step={number}
            key={key}
          >
            <span>{number}</span>
            <div>
              <strong>{i18n.t(key)}</strong>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
