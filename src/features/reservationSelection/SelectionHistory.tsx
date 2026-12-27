import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { Button } from '../../shared/ui/Button'
import { selectionApi } from './selectionApi'
import type { SelectionScope } from './types/SelectionScope'

export function SelectionHistory({ scope, viewer, revision }: { scope: SelectionScope; viewer: 'customer' | 'restaurant'; revision: number }) {
  const { t, i18n } = useTranslation(), [page, setPage] = useState(1), [retry, setRetry] = useState(0)
  const tr = (key: string) => t('ui.reservationSelection.' + key)
  const result = useWorkspaceOrderRead(`selection-history:${viewer}:${scope.restaurantId}:${scope.reservationId}:${page}:${revision}:${i18n.resolvedLanguage}`, true, retry, signal => selectionApi.history(scope.restaurantId, scope.reservationId, viewer, page, signal))
  return <section aria-label={tr('history')}>{result.loading ? <p role="status">{tr('loading')}</p> : null}{result.error ? <><StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr(result.denied ? 'denied' : 'loadFailed')}</StatusMessage><Button type="button" variant="secondary" onClick={() => setRetry(v => v + 1)}>{tr('refresh')}</Button></> : null}
    {result.data ? <><ol className="selection-history">{result.data.items.map(entry => <li key={entry.revision}><div className="selection-history-heading"><strong>{t('ui.reservationSelection.version', { count: entry.revision })}</strong><time dateTime={entry.changedAt}>{formatReservationDateTime(entry.changedAt)}</time></div><div className="selection-history-snapshot">{entry.items.map(line => <div key={line.itemId}><strong>{line.name} × {line.quantity}</strong><p>{line.initialUnitPrice.toFixed(2)} AZN · {tr('initialPrice')}</p><p className="selection-note"><span>{tr('note')}</span>{line.note || tr('noNote')}</p></div>)}</div></li>)}</ol>{result.data.items.length === 0 ? <p>{tr('historyEmpty')}</p> : null}<PaginationControls {...result.data} pageSize={20} ariaLabel={tr('historyPages')} onPageChange={setPage} /></> : null}
  </section>
}
