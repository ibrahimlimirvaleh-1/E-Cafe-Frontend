import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'
import { useNativeModal } from '../../shared/hooks/useNativeModal'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'

export function PackageCatalogConfirmation({ title, children, danger, busy, error, blocked, onClose, onConfirm }: {
  title: string
  children: ReactNode
  danger?: boolean
  busy: boolean
  error: string
  blocked?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const ref = useNativeModal()
  return createPortal(
    <dialog className="package-confirmation" ref={ref} aria-labelledby={id} onCancel={event => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      <div className="package-stack">
        <h2 id={id}>{title}</h2>
        {children}
        {error ? <StatusMessage tone="danger">{error}</StatusMessage> : null}
        <div className="form-actions">
          <Button autoFocus disabled={busy} onClick={onClose} type="button" variant="secondary">{t('ui.common.cancel')}</Button>
          <Button disabled={busy || blocked} onClick={onConfirm} type="button" variant={danger ? 'danger' : 'primary'}>
            {busy ? t('ui.packageCatalog.saving') : title}
          </Button>
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
