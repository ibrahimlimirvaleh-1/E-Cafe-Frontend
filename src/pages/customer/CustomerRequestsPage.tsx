import { useContext } from 'react'
import { useTranslation } from 'react-i18next'
import { CustomerFeedbackContext } from '../../features/customerFeedback/CustomerFeedbackContext'
import { FeedbackInbox } from '../../features/customerFeedback/FeedbackInbox'
import { useFeedbackScope } from '../../features/customerFeedback/useFeedbackScope'

export default function CustomerRequestsPage() {
  const { t } = useTranslation(), context = useContext(CustomerFeedbackContext), scope = useFeedbackScope('customer', null)
  return context ? <FeedbackInbox runtime={context.runtime} newRequest={context.open} /> : <main className="page"><p role="status">{t(scope ? 'ui.feedback.loading' : 'ui.feedback.accessLost')}</p></main>
}
