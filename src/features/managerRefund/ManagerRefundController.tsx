import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { ManagerRefundBlocked } from './ManagerRefundBlocked'
import { ManagerRefundFlow } from './ManagerRefundFlow'
import { useManagerRefundController, type ManagerRefundControllerInput } from './useManagerRefundController'

export function ManagerRefundController(props: ManagerRefundControllerInput) {
  const { t } = useTranslation()
  const state = useManagerRefundController(props)
  const text = (key: string) => t('ui.managerRefund.' + key)
  if (!state.sessionId)
    return (
      <StatusMessage tone="danger" dismissible={false} autoHideMs={false}>
        {text('denied')}
      </StatusMessage>
    )
  if (state.booting)
    return (
      <StatusMessage tone="info" dismissible={false} autoHideMs={false}>
        {text('loading')}
      </StatusMessage>
    )
  if (state.fatal)
    return (
      <StatusMessage tone="danger" dismissible={false} autoHideMs={false}>
        {state.error || text('denied')}
      </StatusMessage>
    )
  if (state.blocked)
    return (
      <>
        <Link className="manager-refund-back" to={state.backPath}>
          <ArrowLeft size={16} />
          {text('backToOrderShort')}
        </Link>
        <ManagerRefundBlocked code={state.blockedCode} />
      </>
    )
  return <ManagerRefundFlow {...state.flow} />
}
