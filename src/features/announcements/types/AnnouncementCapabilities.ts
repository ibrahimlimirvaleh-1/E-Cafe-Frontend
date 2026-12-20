import type { AnnouncementImagePolicy } from './AnnouncementImagePolicy'

export type AnnouncementCapabilities = { roleIds: number[]; maximumTargetPathLength: number; maximumTitleLength: number; maximumBodyLength: number; maximumButtonLabelLength?: number; image?: AnnouncementImagePolicy | null }
