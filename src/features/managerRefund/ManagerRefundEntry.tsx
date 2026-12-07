import { ArrowRight, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { managerRefundApi } from './managerRefundApi'
import { managerRefundBlockedKey } from './managerRefundMessages'
import { managerRefundCanCheck } from './managerRefundView'
import './manager-refund.css'

export function ManagerRefundEntry({ restaurantId, orderId }: { restaurantId: number; orderId: number }) {
  const { t } = useTranslation()
  const auth = useAuth()
  const [revision, setRevision] = useState(0)
  const allowed =
    auth.user?.roleId === '3' &&
    auth.user.restaurantId === String(restaurantId) &&
    auth.isProfileVerified &&
    hasPermission(auth.user, 'ManagePayments')
  const context = useWorkspaceOrderRead(
    `refund-entry:${restaurantId}:${orderId}`,
    allowed,
    revision,
    signal => managerRefundApi.context(restaurantId, orderId, signal),
  )
  if (!allowed || context.missing || context.denied || context.loading) return null
  if (context.error)
    return (
      <section className="manager-refund-entry">
        <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>
          {t('ui.managerRefund.loadFailed')}
        </StatusMessage>
        <Button type="button" variant="secondary" onClick={() => setRevision(value => value + 1)}>
          <RefreshCw size={16} />
          {t('ui.managerRefund.retry')}
        </Button>
      </section>
    )
  if (!context.data || (!context.data.payments.length && !context.data.refunds.length)) return null
  const pending = context.data.refunds.find(operation => managerRefundCanCheck(operation.status))
  const canCreate =
    context.data.capability.canCreate &&
    context.data.capability.mode === 'Simulation' &&
    context.data.payments.some(payment => payment.canCreate && payment.isTest)
  const blocked =
    context.data.capability.blockedCode ||
    context.data.payments.find(payment => payment.blockedCode)?.blockedCode
  return (
    <section className="manager-refund-entry">
      <h2>{t('ui.managerRefund.title')}</h2>
      {canCreate || pending || context.data.refunds.length ? (
        <Link
          className="manager-refund-entry-link"
          to={`/admin/orders/${orderId}/refund?restaurantId=${restaurantId}${pending ? `&sourcePaymentId=${pending.sourcePaymentId}&refundId=${pending.id}` : ''}`}
        >
          {t(
            'ui.managerRefund.' +
              (pending ? 'checkStatus' : context.data.refunds.length ? 'openRefunds' : 'startTest'),
          )}
          <ArrowRight size={16} />
        </Link>
      ) : (
        <>
          <Button type="button" disabled>
            {t('ui.managerRefund.title')}
          </Button>
          <p>{t('ui.managerRefund.' + managerRefundBlockedKey(blocked, 'blocked.paymentsDisabled'))}</p>
        </>
      )}
    </section>
  )
}
