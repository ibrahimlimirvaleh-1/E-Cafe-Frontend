import type { AdminAnnouncement } from './AdminAnnouncement'

export type AnnouncementDraft = Pick<AdminAnnouncement, 'destination' | 'roleIds' | 'texts' | 'expiresAtUtc' | 'restaurantId' | 'targetPath' | 'imageFileId'>
