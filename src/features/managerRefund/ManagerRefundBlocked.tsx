import { useTranslation } from 'react-i18next'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { managerRefundBlockedKey } from './managerRefundMessages'

export function ManagerRefundBlocked({ code }: { code: string | null }) {
  const { t } = useTranslation()
  return (
    <StatusMessage tone="warning" dismissible={false} autoHideMs={false}>
      {t('ui.managerRefund.' + managerRefundBlockedKey(code))}
    </StatusMessage>
  )
}
