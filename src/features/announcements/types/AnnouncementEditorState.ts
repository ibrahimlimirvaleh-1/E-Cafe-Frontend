import type { AdminAnnouncement } from './AdminAnnouncement'
import type { AnnouncementDraft } from './AnnouncementDraft'

export type AnnouncementEditorState = {
  draft: AnnouncementDraft
  existing: AdminAnnouncement | null
  expiry: string
  language: 'az' | 'en' | 'ru'
}
