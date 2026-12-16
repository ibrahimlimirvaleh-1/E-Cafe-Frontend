import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { usePublicHoliday } from './HolidayPublicProvider'
import './holiday-brand.css'
export function HolidayBrandMark() {
  const { t } = useTranslation(), config = usePublicHoliday()
  return config.enabled && config.presetKey ? <span className="holiday-brand-mark" role="img" aria-label={t(`ui.holiday.name.${config.presetKey}`)} title={t(`ui.holiday.name.${config.presetKey}`)}><Sparkles size={14} aria-hidden="true" /></span> : null
}
