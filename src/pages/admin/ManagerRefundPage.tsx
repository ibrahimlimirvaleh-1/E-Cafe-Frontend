import { ArrowLeft, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { managerRefundApi } from '../../features/managerRefund/managerRefundApi'
import { managerRefundCanCheck } from '../../features/managerRefund/managerRefundView'
import { ManagerRefundController } from '../../features/managerRefund/ManagerRefundController'
import { ManagerRefundBlocked } from '../../features/managerRefund/ManagerRefundBlocked'
import { useWorkspaceOrderRead } from '../../features/workspaceOrders/useWorkspaceOrderRead'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { i18n } from '../../shared/i18n/i18n'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'

const t = (key: string) => i18n.t('ui.managerRefund.' + key)
const positiveId = (value: string | null | undefined) =>
  value && /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : 0

export function ManagerRefundPage() {
  useTranslation()
  const auth = useAuth()
  const { orderId: orderParam } = useParams()
  const [params] = useSearchParams()
  const restaurantId = positiveId(params.get('restaurantId'))
  const orderId = positiveId(orderParam)
  const invalidReference = Boolean(
    (params.has('refundId') && !positiveId(params.get('refundId'))) ||
      (params.has('sourcePaymentId') && !positiveId(params.get('sourcePaymentId'))),
  )
  const allowed = Boolean(
    !invalidReference &&
      auth.user?.roleId === '3' &&
      hasPermission(auth.user, 'ManagePayments') &&
      auth.isProfileVerified &&
      restaurantId &&
      orderId &&
      String(restaurantId) === auth.user.restaurantId,
  )
  const key = `${auth.scopeRevision}:${auth.user?.userId}:${auth.user?.roleId}:${auth.user?.restaurantId}:${restaurantId}:${orderId}:${params.get('sourcePaymentId')}:${params.get('refundId')}`
  return (
    <main className="admin-page manager-refund-page">
      {allowed ? (
        <ManagerRefundPageContent key={key} restaurantId={restaurantId} orderId={orderId} />
      ) : (
        <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>
          {t(
            invalidReference
              ? 'notFound'
              : auth.user?.roleId === '3' && !auth.isProfileVerified
                ? 'loading'
                : 'denied',
          )}
        </StatusMessage>
      )}
    </main>
  )
}
function ManagerRefundPageContent({ restaurantId, orderId }: { restaurantId: number; orderId: number }) {
  const [params, setParams] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const context = useWorkspaceOrderRead(`manager-refund:${restaurantId}:${orderId}`, true, revision, signal =>
    managerRefundApi.context(restaurantId, orderId, signal),
  )
  const requestedPayment = positiveId(params.get('sourcePaymentId'))
  const refundId = positiveId(params.get('refundId'))
  const active = context.data?.refunds.find(operation => managerRefundCanCheck(operation.status))
  const requestedOperation = context.data?.refunds.find(operation => operation.id === refundId)
  const paymentId =
    requestedPayment ||
    requestedOperation?.sourcePaymentId ||
    active?.sourcePaymentId ||
    (context.data?.payments.length === 1 ? context.data.payments[0].id : 0)
  const payment = context.data?.payments.find(payment => payment.id === paymentId)
  const back = '/admin/orders/' + orderId + '?restaurantId=' + restaurantId
  if (!context.data)
    return (
      <>
        <Link className="manager-refund-back" to={back}>
          <ArrowLeft size={16} />
          {t('backToOrderShort')}
        </Link>
        <StatusMessage tone={context.error ? 'danger' : 'info'} autoHideMs={false} dismissible={false}>
          {context.error ? (context.denied ? t('denied') : t('loadFailed')) : t('loading')}
        </StatusMessage>
        {context.error && !context.denied ? (
          <Button type="button" variant="secondary" onClick={() => setRevision(value => value + 1)}>
            <RefreshCw size={16} />
            {t('retry')}
          </Button>
        ) : null}
      </>
    )
  return (
    <>
      {context.data.refunds.length ? (
        <nav className="manager-refund-history" aria-label={t('openRefunds')}>
          {context.data.refunds.map(value => (
            <Link
              key={value.id}
              aria-current={refundId === value.id ? 'page' : undefined}
              to={`/admin/orders/${orderId}/refund?restaurantId=${restaurantId}&sourcePaymentId=${value.sourcePaymentId}&refundId=${value.id}`}
            >
              #{value.id} · {t('outcome.' + value.status)}
            </Link>
          ))}
        </nav>
      ) : null}
      {context.data.payments.length > 1 ? (
        <label className="ui-field manager-refund-payment-picker">
          <span>{t('choosePayment')}</span>
          <select
            value={paymentId || ''}
            disabled={busy}
            onChange={event => {
              const query = new URLSearchParams(params)
              query.set('sourcePaymentId', event.target.value)
              query.delete('refundId')
              setParams(query, { replace: true })
            }}
          >
            <option value="">{t('choosePayment')}</option>
            {context.data.payments.map(item => (
              <option key={item.id} value={item.id}>
                #{item.id} · {item.originalAmount.toFixed(2)} {item.currencyCode}
                {item.isTest ? ' · ' + t('testMode') : ''}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {payment ? (
        <ManagerRefundController
          context={context.data}
          payment={payment}
          refundId={refundId}
          onBusy={setBusy}
          revalidate={() => setRevision(value => value + 1)}
        />
      ) : (
        <>
          <Link className="manager-refund-back" to={back}>
            <ArrowLeft size={16} />
            {t('backToOrderShort')}
          </Link>
          {paymentId ? (
            <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>
              {t('notFound')}
            </StatusMessage>
          ) : (
            <ManagerRefundBlocked code={context.data.capability.blockedCode || 'noPaidPayment'} />
          )}
        </>
      )}
    </>
  )
}
