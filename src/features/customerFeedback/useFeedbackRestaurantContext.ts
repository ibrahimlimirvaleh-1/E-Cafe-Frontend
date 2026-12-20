import { useContext, useEffect } from 'react'
import { CustomerFeedbackContext } from './CustomerFeedbackContext'
import { positive } from './feedbackValidation'

export function useFeedbackRestaurantContext(id: string | undefined, name: string | undefined) {
  const setRestaurant = useContext(CustomerFeedbackContext)?.setRestaurant
  useEffect(() => {
    if (!setRestaurant || !id || !positive(Number(id)) || !name) return
    setRestaurant({ id: Number(id), name })
    return () => setRestaurant(null)
  }, [id, name, setRestaurant])
}
