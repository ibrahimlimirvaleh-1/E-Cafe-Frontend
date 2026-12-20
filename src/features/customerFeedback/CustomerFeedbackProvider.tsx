import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Headphones } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { CustomerFeedbackContext } from './CustomerFeedbackContext'
import { FeedbackDialog } from './FeedbackDialog'
import { FeedbackChooser } from './FeedbackChooser'
import { FeedbackCreateForm } from './FeedbackCreateForm'
import { FeedbackOperationStatus } from './FeedbackOperationStatus'
import { useFeedbackScope } from './useFeedbackScope'
import { useFeedbackRuntime } from './useFeedbackRuntime'
import { useFeedbackPlacement } from './useFeedbackPlacement'
import type { FeedbackScope } from './types/FeedbackScope'
import type { FeedbackRestaurant } from './types/FeedbackRestaurant'
import type { FeedbackCreateDraft } from './types/FeedbackCreateDraft'
import type { CustomerFeedbackState } from './types/CustomerFeedbackState'
import './feedback.css'

const emptyDraft = (): FeedbackCreateDraft => ({ restaurant: null, body: '', file: null, imageFileId: null, record: null })
export function CustomerFeedbackProvider({ children }: { children: ReactNode }) {
  const scope = useFeedbackScope('customer', null), { scopeRevision } = useAuth()
  const [published, setPublished] = useState<{ key: string; state: CustomerFeedbackState } | null>(null)
  const identity = useRef({ requested: '', generation: 0 })
  const requested = scope ? `${scope.key}:${scopeRevision}` : ''
  if (identity.current.requested !== requested) identity.current = { requested, generation: identity.current.generation + 1 }
  const key = `${requested}:${identity.current.generation}`
  // Feature access changes must not remount the site's existing route tree.
  return <CustomerFeedbackContext.Provider value={scope && published?.key === key ? published.state : null}>
    {children}
    {scope ? <CustomerFeedbackRuntime key={key} scope={scope} publish={state => setPublished({ key, state })} /> : null}
  </CustomerFeedbackContext.Provider>
}
function CustomerFeedbackRuntime({ scope, publish }: { scope: FeedbackScope; publish: (state: CustomerFeedbackState) => void }) {
  const { t } = useTranslation(), runtime = useFeedbackRuntime(scope), navigate = useNavigate(), location = useLocation()
  const button = useRef<HTMLButtonElement>(null), placement = useFeedbackPlacement(location.pathname)
  const [open, setOpen] = useState(false), [target, setTarget] = useState<'restaurant' | 'support' | null>(null)
  const [restaurant, setRestaurant] = useState<FeedbackRestaurant | null>(null)
  const [drafts, setDrafts] = useState({ restaurant: emptyDraft(), support: emptyDraft() })
  const handled = useRef<string | null>(null)
  const recovery = runtime.operation.pending
  const openHelp = useCallback(() => {
    if (recovery?.kind === 'create') {
      setTarget(recovery.body.destination)
      setDrafts(old => ({ ...old, [recovery.body.destination]: { restaurant: recovery.body.restaurantId ? { id: recovery.body.restaurantId, name: old.restaurant.restaurant?.id === recovery.body.restaurantId ? old.restaurant.restaurant.name : `#${recovery.body.restaurantId}` } : null, body: recovery.body.body, imageFileId: recovery.body.imageFileId, file: old[recovery.body.destination].file, record: old[recovery.body.destination].record } }))
    } else setTarget(null)
    setOpen(true)
  }, [recovery])
  const publisher = useRef(publish); publisher.current = publish
  useLayoutEffect(() => {
    publisher.current({ runtime, open: openHelp, setRestaurant })
  }, [runtime.caps, runtime.error, runtime.loading, runtime.language, runtime.revision, runtime.operation.phase, runtime.operation.error, runtime.operation.pending, runtime.operation.last, openHelp])
  useEffect(() => {
    const saved = runtime.operation.last
    if (!saved || saved.kind !== 'create' || handled.current === saved.requestId || !scope.current()) return
    handled.current = saved.requestId
    setOpen(false); setDrafts({ restaurant: emptyDraft(), support: emptyDraft() })
    navigate(`/requests?threadId=${saved.threadId}`)
  }, [runtime.operation.last, navigate, scope])
  const history = () => { setOpen(false); navigate('/requests') }
  return <>
    <button ref={button} type="button" className="feedback-launcher" title={t('ui.feedback.helpCenter')} aria-label={t('ui.feedback.helpCenter')} aria-haspopup="dialog" hidden={placement.hidden} style={{ '--feedback-clearance': `${placement.bottom}px` } as CSSProperties} onClick={openHelp}><Headphones size={25} aria-hidden="true" /></button>
    {open ? <FeedbackDialog title={t(target ? 'ui.feedback.newRequest' : 'ui.feedback.helpTitle')} description={t(target ? 'ui.feedback.private' : 'ui.feedback.helpDescription')} onClose={() => setOpen(false)} returnFocus={() => button.current?.focus()}>
      {runtime.loading ? <p className="feedback-pad" role="status">{t('ui.feedback.loading')}</p> : runtime.error ? <div className="feedback-pad" role="alert"><p>{t('ui.feedback.loadError')}</p><button type="button" className="feedback-link" onClick={runtime.refresh}>{t('ui.feedback.retry')}</button></div> : !runtime.caps?.canCreate ? <p className="feedback-pad" role="alert">{t('ui.feedback.accessLost')}</p> : target ? <FeedbackCreateForm runtime={runtime} destination={target} draft={drafts[target]} onChange={draft => setDrafts(old => ({ ...old, [target]: draft }))} onBack={() => setTarget(null)} /> : <>
        {runtime.operation.pending ? <div className="feedback-pad"><FeedbackOperationStatus operation={runtime.operation} /></div> : null}
        <FeedbackChooser onSelect={destination => { if (runtime.operation.locked) return; if (destination === 'restaurant' && restaurant && !drafts.restaurant.restaurant) setDrafts(old => ({ ...old, restaurant: { ...old.restaurant, restaurant } })); setTarget(destination) }} onHistory={history} />
      </>}
    </FeedbackDialog> : null}
  </>
}
