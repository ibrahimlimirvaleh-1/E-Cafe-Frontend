import { destinationRoles, isDestination, parseAdminAnnouncement, parseAnnouncementDraft } from './announcementApi'
import type { AnnouncementEditorState } from './types/AnnouncementEditorState'

function parseEditorState(value: unknown): AnnouncementEditorState {
  if (!value || typeof value !== 'object') throw Error('Invalid announcement editor')
  const r = value as Record<string, unknown>
  if (!r.draft || typeof r.draft !== 'object' || typeof r.language !== 'string' || !['az', 'en', 'ru'].includes(r.language) || typeof r.expiry !== 'string' || r.expiry.length > 32) throw Error('Invalid announcement editor')
  const d = r.draft as Record<string, unknown>
  if (!isDestination(d.destination) || !Array.isArray(d.roleIds) || d.roleIds.length > 6 || new Set(d.roleIds).size !== d.roleIds.length || d.roleIds.some(role => !Number.isSafeInteger(role) || role < 1 || role > 6)) throw Error('Invalid announcement editor audience')
  if (d.destination === 'InternalLink' && (typeof d.targetPath !== 'string' || d.targetPath.length > 2048)) throw Error('Invalid announcement editor path')
  // Incomplete/invalid input is draft data only; API writes still use the strict parser.
  const normalized = parseAnnouncementDraft({ ...d, roleIds: d.roleIds.length ? d.roleIds : [destinationRoles[d.destination][0]], ...(d.destination === 'InternalLink' ? { targetPath: '/account' } : {}) })
  return {
    draft: { ...normalized, roleIds: d.roleIds as number[], targetPath: d.destination === 'InternalLink' ? d.targetPath as string : normalized.targetPath },
    existing: r.existing === null ? null : parseAdminAnnouncement(r.existing),
    expiry: r.expiry,
    language: r.language as AnnouncementEditorState['language'],
  }
}

export function readAnnouncementEditor(key: string): AnnouncementEditorState | null {
  const raw = sessionStorage.getItem(key)
  if (raw === null) return null
  if (raw.length > 32768) throw Error('Invalid announcement editor')
  return parseEditorState(JSON.parse(raw))
}

export function saveAnnouncementEditor(key: string, value: AnnouncementEditorState) {
  const normalized = parseEditorState(value)
  const raw = JSON.stringify(normalized)
  sessionStorage.setItem(key, raw)
  if (sessionStorage.getItem(key) !== raw) throw Error('Announcement editor storage unavailable')
}

export function clearAnnouncementEditor(key: string) {
  sessionStorage.removeItem(key)
}
