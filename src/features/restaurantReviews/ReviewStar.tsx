import { Star } from 'lucide-react'
import { useId } from 'react'

export function ReviewStar({ fraction }: { fraction: number }) {
  const id = `review-star-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const offset = `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`
  return <Star className="review-star-shape" aria-hidden="true" fill={`url(#${id})`} strokeWidth={1}>
    <defs><linearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%"><stop offset={offset} className="review-star-gold" /><stop offset={offset} className="review-star-empty" /></linearGradient></defs>
  </Star>
}
