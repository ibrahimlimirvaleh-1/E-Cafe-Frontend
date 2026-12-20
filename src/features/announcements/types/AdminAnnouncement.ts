import type { AnnouncementText } from './AnnouncementText'
import type { Destination } from './Destination'

export type AdminAnnouncement = { id: number; version: number; destination: Destination; roleIds: number[]; texts: AnnouncementText[]; createdAtUtc: string; updatedAtUtc: string | null; publishedAtUtc: string | null; expiresAtUtc: string | null; isPublished: boolean; restaurantId: number | null; targetPath: string | null; imageFileId?: number | null; imageUrl?: string | null }
