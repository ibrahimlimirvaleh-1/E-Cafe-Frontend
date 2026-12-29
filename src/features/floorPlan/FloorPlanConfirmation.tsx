import { useId } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNativeModal } from '../../shared/hooks/useNativeModal'

export function FloorPlanConfirmation({ message, disabled, confirm, close }: { message: string; disabled: boolean; confirm: () => void; close: () => void }) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useNativeModal()
  return createPortal(<dialog ref={dialog} className="floor-plan-dialog floor-plan-confirm" aria-labelledby={id}
    onCancel={event => { event.preventDefault(); close() }}>
    <div className="floor-plan-heading"><h2 id={id}>{t('ui.floorPlan.title')}</h2></div>
    <p className="floor-plan-message">{message}</p>
    <footer className="floor-plan-footer">
      <button className="ui-button ui-button-secondary" type="button" onClick={close}>{t('ui.common.cancel')}</button>
      <button className="ui-button ui-button-primary" type="button" disabled={disabled} onClick={confirm}>{t('ui.common.confirm')}</button>
    </footer>
  </dialog>, document.body)
}
