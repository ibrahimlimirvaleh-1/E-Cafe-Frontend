import { ArrowRight, Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AnnouncementDraft } from './types/AnnouncementDraft'
import type { AdminAnnouncement } from './types/AdminAnnouncement'
import { AnnouncementImage } from './AnnouncementImage'
import { announcementTarget } from './announcementApi'

export function AnnouncementPreview({ draft, language, existing, current }: { draft: AnnouncementDraft; language: 'az' | 'en' | 'ru'; existing?: AdminAnnouncement; current: () => boolean }) {
  const { t, i18n } = useTranslation(), text = draft.texts.find(item => item.language === language)!
  const imageId = draft.imageFileId === undefined ? existing?.imageFileId : draft.imageFileId
  const image = imageId ? existing?.imageFileId === imageId ? { kind: 'admin' as const, id: existing.id, version: existing.version } : { kind: 'temporary' as const, id: imageId } : null
  const target = announcementTarget(draft.destination, draft.roleIds[0], null, draft.targetPath)
  return <article className="announcement-preview-card" aria-label={t('ui.announcements.preview')}>
    <AnnouncementImage source={image} current={current} />
    <div className="announcement-preview-content"><span className="announcement-preview-kicker"><Megaphone size={16} aria-hidden="true" />{t('ui.announcements.whatsNew')}</span>
      <h3>{text.title || t('ui.announcementEditor.blankTitle')}</h3><p>{text.body || t('ui.announcementEditor.blankBody')}</p>
      {target ? <span className="announcement-preview-cta">{text.buttonLabel?.trim() || i18n.getFixedT(language)('ui.announcements.open')}<ArrowRight size={16} aria-hidden="true" /></span> : null}
    </div>
  </article>
}
