import type { Announcement } from './Announcement'

export type PendingAnnouncements = { roleId: number; restaurantId: number | null; items: Announcement[]; hasMore: boolean }
