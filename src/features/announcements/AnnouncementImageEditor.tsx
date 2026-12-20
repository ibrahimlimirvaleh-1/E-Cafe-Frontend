import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { announcementApi } from './announcementApi'
import type { AnnouncementImagePolicy } from './types/AnnouncementImagePolicy'

export function AnnouncementImageEditor({ imageFileId, policy, disabled, current, onChange, onBusyChange }: { imageFileId: number | null | undefined; policy: AnnouncementImagePolicy | null | undefined; disabled: boolean; current: () => boolean; onChange: (id: number | null) => void; onBusyChange: (busy: boolean) => void }) {
  const { t } = useTranslation(), input = useRef<HTMLInputElement>(null), request = useRef<AbortController | null>(null)
  const live = useRef(true), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false)
  const ownership = useRef(current); ownership.current = current
  useEffect(() => { live.current = true; return () => { live.current = false; request.current?.abort() } }, [])
  async function upload(file: File) {
    if (!policy || request.current || disabled || !ownership.current()) return
    const controller = new AbortController(); request.current = controller
    setBusy(true); setFailed(false); onBusyChange(true)
    try {
      const id = await announcementApi.upload(file, policy, controller.signal)
      if (live.current && !controller.signal.aborted && ownership.current()) onChange(id)
    } catch { if (live.current && !controller.signal.aborted && ownership.current()) setFailed(true) }
    finally { if (live.current && !controller.signal.aborted && ownership.current()) { request.current = null; setBusy(false); onBusyChange(false) } }
  }
  return <div className="announcement-image-editor">
    <span>{t('ui.announcementEditor.image')} <small>{t('ui.announcementEditor.optional')}</small></span>
    <div><Button type="button" variant="secondary" disabled={disabled || busy || !policy} onClick={() => input.current?.click()}>{busy ? <LoaderCircle size={18} className="announcement-spinner" /> : <ImagePlus size={18} />}{t('ui.announcementEditor.chooseImage')}</Button>
      {imageFileId ? <Button type="button" variant="ghost" disabled={disabled || busy} onClick={() => { setFailed(false); onChange(null) }}><Trash2 size={18} />{t('ui.announcementEditor.removeImage')}</Button> : null}</div>
    <input ref={input} type="file" hidden aria-label={t('ui.announcementEditor.chooseImage')} data-announcement-image disabled={disabled || busy || !policy} accept={policy?.contentTypes.join(',')} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file) }} />
    {busy ? <p role="status">{t('ui.announcementEditor.uploading')}</p> : null}
    {failed ? <p role="alert" className="announcement-field-error">{t('ui.announcementEditor.uploadFailed')}</p> : null}
    {!policy ? <small>{t('ui.announcementEditor.imageUnavailable')}</small> : null}
  </div>
}
