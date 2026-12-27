import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { Button } from '../../shared/ui/Button'
import { arrivalOfferApi } from './arrivalOfferApi'
import { ArrivalConsentResult } from './ArrivalConsentResult'
import type { ArrivalOfferScope } from './types/ArrivalOfferScope'

export function ArrivalConsentHistory({ scope, viewer, revision, timeZone }: { scope: ArrivalOfferScope; viewer: 'customer' | 'restaurant'; revision: number; timeZone?: string | null }) {
  const { t, i18n } = useTranslation(), [page, setPage] = useState(1), [retry, setRetry] = useState(0), tr = (k: string) => t('ui.arrivalOffer.' + k)
  const result = useWorkspaceOrderRead(`arrival-history:${viewer}:${scope.restaurantId}:${scope.reservationId}:${page}:${revision}:${i18n.resolvedLanguage}`, true, retry, signal => arrivalOfferApi.history(scope, viewer, page, signal))
  return <section aria-label={tr('history')}>{result.loading ? <p role="status">{tr('loading')}</p> : null}{result.error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{tr(result.denied ? 'denied' : 'loadFailed')}</p><Button type="button" variant="secondary" onClick={() => setRetry(n => n + 1)}>{tr('refresh')}</Button></StatusMessage> : null}
    {result.data?.items.map(h => <div className="arrival-history-record" key={h.consent.id}><ArrivalConsentResult consent={h.consent} isCurrent={h.isCurrent} timeZone={timeZone} /></div>)}{result.data?.items.length === 0 ? <p>{tr('historyEmpty')}</p> : null}
    {result.data ? <PaginationControls {...result.data} pageSize={20} ariaLabel={tr('historyPages')} onPageChange={setPage} /> : null}
  </section>
}
