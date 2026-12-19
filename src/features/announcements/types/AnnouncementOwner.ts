export type AnnouncementOwner = { key: string; active: boolean; attempted: boolean; settled: boolean; check: AbortController | null; ack: AbortController | null }
