// Display model only; the backend DTO is parsed and mapped separately.
export type ArrivalOfferRowView = { itemId: number; name: string; currentName: string | null; quantity: number; note: string | null; initialUnitPrice: number; currentUnitPrice: number | null; lineTotal: number | null; excluded: boolean; status: 'available' | 'unavailable' | 'removed' }
