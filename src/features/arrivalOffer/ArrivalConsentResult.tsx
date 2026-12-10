import { CheckCircle2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import type { ArrivalConsent } from './types/ArrivalConsent'

export function ArrivalConsentResult({ consent, isCurrent, timeZone }: { consent: ArrivalConsent; isCurrent: boolean; timeZone?: string | null }) {
  const { t } = useTranslation(), tr = (k: string) => t('ui.arrivalOffer.' + k)
  return <section className="arrival-accepted" aria-label={tr('accepted')}><div className="arrival-heading"><div><h3 tabIndex={-1}><CheckCircle2 size={18} /> {tr('saved')}</h3><p>{tr('notOrder')}</p></div><Badge tone={isCurrent ? 'success' : 'warning'}>{tr(isCurrent ? 'currentConsent' : 'historical')}</Badge></div>
    {consent.items.map(l => <div className="arrival-accepted-line" key={l.itemId}><div><b>{l.name} × {l.quantity}</b><p>{l.unitPrice.toFixed(2)} AZN · {tr('currentPrice')}</p><p>{tr('note')}: {l.note || tr('noNote')}</p></div><strong>{l.lineAmount.toFixed(2)} AZN</strong></div>)}
    <div className="arrival-total"><span>{tr('acceptedTotal')}</span><strong>{consent.total.toFixed(2)} AZN</strong></div><p className="arrival-meta"><span>{tr('acceptedAt')}: <time dateTime={consent.acceptedAt}>{formatReservationDateTime(consent.acceptedAt, timeZone || undefined)}</time></span><span>{t('ui.arrivalOffer.version', { count: consent.selectionRevision })} · #{consent.offerId}/v{consent.offerRevision}</span></p>
  </section>
}
