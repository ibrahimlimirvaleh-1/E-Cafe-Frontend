import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { managerRefundQuantityError } from './managerRefundQuantity'
import type { ManagerRefundQuantityFieldProps } from './types/ManagerRefundQuantityFieldProps'

export function ManagerRefundQuantityField({
  name,
  availableQuantity,
  rawQuantity,
  selected,
  disabled,
  onQuantityChange,
}: ManagerRefundQuantityFieldProps) {
  const { t } = useTranslation(undefined, { keyPrefix: 'ui.managerRefund' })
  const errorId = useId()
  const error = selected && availableQuantity > 0
    ? managerRefundQuantityError(rawQuantity, availableQuantity)
    : null

  return (
    <>
      <label className="manager-refund-quantity">
        <span>{t('quantityLimit', { count: availableQuantity })}</span>
        <input
          type="number"
          min={1}
          max={availableQuantity}
          step={1}
          inputMode="numeric"
          value={selected ? rawQuantity : ''}
          disabled={!selected || disabled || availableQuantity === 0}
          aria-label={t('quantityFor', { name })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={event => onQuantityChange(event.target.value)}
        />
      </label>
      <span
        id={errorId}
        className="manager-refund-quantity-error"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {error ? t(error, { count: availableQuantity }) : null}
      </span>
    </>
  )
}
