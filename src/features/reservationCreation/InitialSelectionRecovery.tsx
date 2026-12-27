import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { initialSelectionDraftKey } from './initialSelectionIntent'
import type { InitialSelectionScope } from './types/InitialSelectionScope'
import { useInitialSelectionCreation } from './useInitialSelectionCreation'

export function InitialSelectionRecovery({ scope, requestId }: { scope: InitialSelectionScope; requestId: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const recovery = useInitialSelectionCreation(scope, receipt => {
    try {
      sessionStorage.removeItem(initialSelectionDraftKey(scope))
    } catch { /* A storage cleanup failure does not invalidate the verified receipt. */ }
    navigate('/confirmation?reservationId=' + receipt.reservationId, { replace: true })
  }, () => {}, requestId)
  const reviewParams = new URLSearchParams({
    reservedAt: scope.reservedAt,
    peopleCount: String(scope.peopleCount),
    reviewTable: String(scope.tableId),
  })
  const message = recovery.busy ? 'saving' : recovery.errorKey || 'unknown'

  return <main className="page reservation-menu-page">
    <Link className="preselection-back" to={'/restaurants/' + scope.restaurantId + '/tables?' + reviewParams}>{t('ui.preselection.backToTables')}</Link>
    <PageHeader title={t('ui.reservationCreate.check')} />
    <StatusMessage tone={recovery.phase === 'denied' ? 'danger' : 'warning'} autoHideMs={false} dismissible={false}>
      <p>{t('ui.reservationCreate.' + message)}</p>
      {!recovery.busy && recovery.phase !== 'denied' && (recovery.phase === 'unknown' || recovery.errorKey) ? <Button type="button" variant="secondary" onClick={recovery.check}>{t('ui.reservationCreate.check')}</Button> : null}
    </StatusMessage>
  </main>
}
