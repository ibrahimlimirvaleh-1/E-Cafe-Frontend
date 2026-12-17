import { ChevronDown, Clock3, CloudOff, RefreshCw, Wifi } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Brand } from '../layout/Brand'
import './session-restore-error.css'

export function SessionRestoreError({ isRestoring, retryFailed, onRetry }: { isRestoring: boolean; retryFailed: boolean; onRetry: () => void }) {
  const { t } = useTranslation()
  const titleId = useId(), descriptionId = useId()
  const checking = t('ui.shared.auth.auth_context.yoxlanilir_b497d3')
  return <main className="session-restore-screen">
    <header className="session-restore-brand"><Brand linked={false} /></header>
    <section className="session-restore-core" aria-labelledby={titleId} aria-describedby={descriptionId}>
      <div className="session-restore-icon" aria-hidden="true"><CloudOff size={27} strokeWidth={1.5} /></div>
      <h1 id={titleId}>{t('ui.shared.auth.auth_context.baglanti_problemi_3b4e1f')}</h1>
      <p id={descriptionId} className="session-restore-description" role="alert">{t('ui.sessionRestore.description')}</p>
      <div className="session-restore-actions">
        <button className="session-restore-retry" type="button" disabled={isRestoring} aria-busy={isRestoring} onClick={onRetry}>
          <RefreshCw size={17} aria-hidden="true" />
          <span>{isRestoring ? checking : t('ui.shared.auth.auth_context.yeniden_yoxla_9c69a3')}</span>
        </button>
        <div role="status" aria-live="polite" aria-atomic="true" className={retryFailed && !isRestoring ? 'session-restore-feedback' : 'session-restore-status-hidden'}>
          {isRestoring ? checking : retryFailed ? t('ui.sessionRestore.retryFailed') : ''}
        </div>
      </div>
      <details className="session-restore-help">
        <summary>{t('ui.sessionRestore.help')}<ChevronDown size={15} aria-hidden="true" /></summary>
        <ul>
          <li><Wifi size={15} aria-hidden="true" /><span>{t('ui.sessionRestore.helpConnection')}</span></li>
          <li><Clock3 size={15} aria-hidden="true" /><span>{t('ui.sessionRestore.helpLater')}</span></li>
        </ul>
      </details>
    </section>
  </main>
}
