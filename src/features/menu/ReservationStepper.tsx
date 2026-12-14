import type { ReservationStepperProps } from './types/ReservationStepperProps'
import { i18n } from '../../shared/i18n/i18n'
import './reservation-stepper.css'
const steps = [{ key: 'ui.step.time', phase: 1 }, { key: 'ui.step.table', phase: 2 }, { key: 'ui.step.confirm', phase: 4 }]

export function ReservationStepper({ activeStep, includeSelection = false }: ReservationStepperProps) {
  const shown = includeSelection ? [steps[0], steps[1], { key: 'ui.step.menu', phase: 3 }, steps[2]] : steps
  return (
    <div className={`reservation-stepper${includeSelection ? ' reservation-stepper--with-selection' : ' reservation-stepper--without-menu'}`} aria-label={i18n.t('ui.features.menu.reservation_stepper.rezervasiya_addimlari_474057')}>
      {shown.map((step, index) => {
        const number = index + 1
        const state = step.phase < activeStep ? 'complete' : step.phase === activeStep ? 'active' : 'upcoming'

        return (
          <div
            aria-current={step.phase === activeStep ? 'step' : undefined}
            className={`reservation-step ${state}`}
            data-step={number}
            key={step.key}
          >
            <span>{number}</span>
            <div>
              <strong>{i18n.t(step.key)}</strong>
            </div>
          </div>
        )
      })}
    </div>
  )
}
