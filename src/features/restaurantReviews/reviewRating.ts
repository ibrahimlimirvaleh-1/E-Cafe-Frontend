export function isReviewRating(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 5 && Number(value.toFixed(1)) === value
}

export function parseReviewRatingInput(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!/^\d+(?:\.\d+)?$/.test(text)) return null
  const fraction = text.split('.')[1]?.replace(/0+$/, '') || ''
  if (fraction.length > 1) return null
  const rating = Number(text)
  return isReviewRating(rating) ? rating : null
}

export function formatReviewRating(value: number, language?: string): string {
  return new Intl.NumberFormat(language || 'az', { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }).format(value)
}
