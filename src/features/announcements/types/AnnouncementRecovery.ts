import type { AdminAnnouncement } from './AdminAnnouncement'
import type { AnnouncementDraft } from './AnnouncementDraft'

export type AnnouncementRecovery = { nonce: string; action: 'save' | 'publish' | 'unpublish'; draft: AnnouncementDraft; existing: AdminAnnouncement | null }
