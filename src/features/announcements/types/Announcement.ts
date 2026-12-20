import type { Destination } from './Destination'

export type Announcement = { id: number; version: number; title: string; body: string; destination: Destination; publishedAtUtc: string; restaurantId: number | null; targetPath: string | null; buttonLabel?: string | null; imageUrl?: string | null }
