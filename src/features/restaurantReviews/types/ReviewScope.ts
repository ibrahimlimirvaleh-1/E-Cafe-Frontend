export type ReviewScope = { key: string; restaurantId: number; mode: 'customer' | 'manager' | 'admin'; current: () => boolean }
