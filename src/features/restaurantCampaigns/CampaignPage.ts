import type { Campaign } from './Campaign'

export type CampaignPage = { items: Campaign[]; hasMore: boolean; nextBeforeId: number | null; limits?: { titleMaxLength: number; bodyMaxLength: number } }
