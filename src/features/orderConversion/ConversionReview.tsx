import { useEffect, useRef } from 'react'
import { Check, ChefHat } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { ConversionTerms } from './ConversionTerms'
import type { ConversionReviewProps } from './types/ConversionReviewProps'

export function ConversionReview({ busy, disabled, error, onCancel, onConfirm, ...terms }: ConversionReviewProps) {
  const { t } = useTranslation(), heading = useRef<HTMLHeadingElement>(null), controls = useRef({ busy, onCancel })
  controls.current = { busy, onCancel }
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    heading.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !controls.current.busy) { event.preventDefault(); controls.current.onCancel() } }
    heading.current?.parentElement?.addEventListener('keydown', onKey)
    const root = heading.current?.parentElement
    return () => { root?.removeEventListener('keydown', onKey); if (previous?.isConnected) previous.focus({ preventScroll: true }) }
  }, [])
  return <section className="conversion-review" aria-label={t('ui.orderConversion.reviewTitle')}><h3 ref={heading} tabIndex={-1}>{t('ui.orderConversion.reviewTitle')}</h3><p className="conversion-hint">{t('ui.orderConversion.reviewHint')}</p>
    <ConversionTerms {...terms} />
    <StatusMessage tone="info" autoHideMs={false} dismissible={false}><ChefHat size={18} aria-hidden="true" /><strong>{t('ui.orderConversion.noAutomaticSend')}</strong><p>{t('ui.orderConversion.noStockOnCreate')}</p></StatusMessage>
    {error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{error}</StatusMessage> : null}
    <div className="conversion-actions"><Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>{t('ui.orderConversion.back')}</Button><Button type="button" disabled={busy || disabled} onClick={onConfirm}><Check size={16} />{t(busy ? 'ui.orderConversion.creating' : 'ui.orderConversion.confirm')}</Button></div>
  </section>
}
