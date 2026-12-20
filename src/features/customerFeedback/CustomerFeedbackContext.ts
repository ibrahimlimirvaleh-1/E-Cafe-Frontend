import { createContext } from 'react'
import type { CustomerFeedbackState } from './types/CustomerFeedbackState'

export const CustomerFeedbackContext = createContext<CustomerFeedbackState | null>(null)
