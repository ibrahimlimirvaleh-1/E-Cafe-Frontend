import { parseAdminAnnouncement, parseAnnouncementDraft } from './announcementApi'
import type { AnnouncementRecovery } from './types/AnnouncementRecovery'

export function readAnnouncementRecovery(key: string): AnnouncementRecovery | null {
  const raw = sessionStorage.getItem(key)
  if (raw === null) return null
  if (raw.length > 32768) throw Error('Invalid announcement recovery')
  const value = JSON.parse(raw)
  if (!value || typeof value !== 'object' || typeof value.nonce !== 'string' || !/^[a-f0-9-]{36}$/i.test(value.nonce) || !['save', 'publish', 'unpublish'].includes(value.action)) throw Error('Invalid announcement recovery')
  const existing = value.existing === null ? null : parseAdminAnnouncement(value.existing)
  if (value.action !== 'save' && !existing) throw Error('Invalid announcement recovery target')
  return { nonce: value.nonce, action: value.action, draft: parseAnnouncementDraft(value.draft), existing }
}
export function saveAnnouncementRecovery(key: string, value: AnnouncementRecovery) {
  if (readAnnouncementRecovery(key)) throw Error('Announcement result must be checked first')
  const normalized = { ...value, draft: parseAnnouncementDraft(value.draft), existing: value.existing ? parseAdminAnnouncement(value.existing) : null }
  sessionStorage.setItem(key, JSON.stringify(normalized))
  const stored = readAnnouncementRecovery(key)
  if (!stored || JSON.stringify(stored) !== JSON.stringify(normalized)) throw Error('Announcement recovery unavailable')
  return stored
}
export function clearAnnouncementRecovery(key: string, value: AnnouncementRecovery) {
  const stored = readAnnouncementRecovery(key)
  if (!stored || JSON.stringify(stored) !== JSON.stringify(value)) throw Error('Announcement recovery ownership changed')
  sessionStorage.removeItem(key)
}
