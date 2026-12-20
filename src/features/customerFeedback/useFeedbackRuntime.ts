import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { feedbackApi } from './feedbackApi'
import { useFeedbackOperation } from './useFeedbackOperation'
import type { FeedbackCapabilities } from './types/FeedbackCapabilities'
import type { FeedbackScope } from './types/FeedbackScope'

export function useFeedbackRuntime(scope: FeedbackScope) {
  const { i18n } = useTranslation(), language = i18n.resolvedLanguage || i18n.language
  const [read, setRead] = useState<{ caps: FeedbackCapabilities | null; error: boolean; loading: boolean }>({ caps: null, error: false, loading: true })
  const [attempt, setAttempt] = useState(0), current = useRef(scope); current.current = scope
  useEffect(() => {
    const controller = new AbortController()
    setRead({ caps: null, error: false, loading: true })
    void feedbackApi.capabilities(current.current, controller.signal).then(caps => { if (!controller.signal.aborted && current.current.current()) setRead({ caps, error: false, loading: false }) }).catch(() => { if (!controller.signal.aborted && current.current.current()) setRead({ caps: null, error: true, loading: false }) })
    return () => controller.abort()
  }, [attempt, language])
  const operation = useFeedbackOperation(scope, read.caps?.maximumRequestBytes ?? null)
  return { scope, ...read, operation, language, revision: `${attempt}:${operation.last?.requestId ?? ''}`, refresh: () => setAttempt(value => value + 1) }
}
