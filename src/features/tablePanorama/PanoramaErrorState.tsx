import { ArrowLeft, RefreshCw, ImageOff } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function PanoramaErrorState({ retry, close }: { retry: () => void; close: () => void }) {
  const { t } = useTranslation()
  return <div className="panorama-state panorama-error" role="alert"><ImageOff size={28} aria-hidden="true" /><h3>{t('ui.tablePanorama.loadFailed')}</h3><p>{t('ui.tablePanorama.fallback')}</p><div>
    <button type="button" className="ui-button ui-button-secondary" onClick={retry}><RefreshCw size={16} aria-hidden="true" />{t('ui.tablePanorama.retry')}</button>
    <button type="button" className="ui-button ui-button-primary" onClick={close}><ArrowLeft size={16} aria-hidden="true" />{t('ui.tablePanorama.back')}</button>
  </div></div>
}
