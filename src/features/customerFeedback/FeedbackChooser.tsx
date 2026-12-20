import { ArrowRight, Headphones, History, Store } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { FeedbackChooserProps } from './types/FeedbackChooserProps'

export function FeedbackChooser({ onSelect, onHistory }: FeedbackChooserProps) {
  const { t } = useTranslation()
  return <>
    <div className="feedback-choices">
      <button type="button" onClick={() => onSelect('support')}><span className="feedback-choice-icon"><Headphones size={24} aria-hidden="true" /></span><span><strong>{t('ui.feedback.contactAdmin')}</strong><small>{t('ui.feedback.adminTopics')}</small></span><ArrowRight size={18} aria-hidden="true" /></button>
      <button type="button" onClick={() => onSelect('restaurant')}><span className="feedback-choice-icon"><Store size={24} aria-hidden="true" /></span><span><strong>{t('ui.feedback.contactRestaurant')}</strong><small>{t('ui.feedback.restaurantTopics')}</small></span><ArrowRight size={18} aria-hidden="true" /></button>
    </div>
    <footer className="feedback-dialog-footer"><button type="button" className="feedback-link" onClick={onHistory}><History size={18} aria-hidden="true" />{t('ui.feedback.myRequests')}</button></footer>
  </>
}
