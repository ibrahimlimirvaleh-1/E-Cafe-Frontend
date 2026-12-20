import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { announcementApi } from './announcementApi'
import type { AnnouncementImageSource } from './types/AnnouncementImageSource'

export function AnnouncementImage({ source, current }: { source: AnnouncementImageSource | null; current: () => boolean }) {
  const { t } = useTranslation(), [image, setImage] = useState<{ key: string; url: string } | null>(null), [failed, setFailed] = useState(false)
  const key = JSON.stringify(source), liveCurrent = useRef(current); liveCurrent.current = current
  useEffect(() => {
    const controller = new AbortController(); let url: string | null = null
    setImage(null); setFailed(false)
    if (source && liveCurrent.current()) void announcementApi.image(source, controller.signal).then(blob => {
      if (controller.signal.aborted || !liveCurrent.current()) return
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(blob.type)) throw Error('Invalid announcement image bytes')
      url = URL.createObjectURL(blob); setImage({ key, url })
    }).catch(() => { if (!controller.signal.aborted && liveCurrent.current()) setFailed(true) })
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url) }
    // The source key includes target, version and kind; parent remounts on auth scope changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (!source || !liveCurrent.current()) return null
  return image?.key === key ? <img className="announcement-image" src={image.url} alt="" onError={() => { setImage(null); setFailed(true) }} /> : <p className="announcement-image-status" role="status">{t(failed ? 'ui.announcementEditor.imageFailed' : 'ui.announcements.loading')}</p>
}
