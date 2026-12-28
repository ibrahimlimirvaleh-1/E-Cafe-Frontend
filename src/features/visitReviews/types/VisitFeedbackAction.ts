export type VisitFeedbackAction =
  | { kind: 'create'; visitId: number; itemId: number | null; expectedVersion: number; rating: number; comment: string | null }
  | { kind: 'edit'; reviewId: number; expectedVersion: number; rating: number; comment: string | null }
  | { kind: 'delete'; reviewId: number; expectedVersion: number }
  | { kind: 'like'; reviewId: number; expectedVersion: number; liked: boolean }
  | { kind: 'reply'; reviewId: number; body: string }
  | { kind: 'report'; reviewId: number; reason: string }
  | { kind: 'moderate'; targetId: number; expectedVersion: number; restricted: boolean; reason: string }
