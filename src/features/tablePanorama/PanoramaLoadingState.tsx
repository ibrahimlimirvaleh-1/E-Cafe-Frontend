import { LoaderCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function PanoramaLoadingState() {
  const { t } = useTranslation()
  return <div className="panorama-state" role="status"><LoaderCircle className="panorama-spinner" size={28} aria-hidden="true" /><p>{t('ui.tablePanorama.loading')}</p></div>
}
