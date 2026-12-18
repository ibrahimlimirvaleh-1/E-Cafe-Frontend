export type ReviewScope = { key: string; restaurantId: number; mode: 'customer' | 'manager' | 'admin' | 'reaction'; current: () => boolean }
