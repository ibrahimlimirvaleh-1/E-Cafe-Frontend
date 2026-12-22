// Catalogue UI uses server-local today; legacy API consumers may still send ReservationDate.
export function stripLegacyCatalogDate(search: string): string | null {
  const query = new URLSearchParams(search)
  const keys = [...query.keys()].filter(key => key.toLowerCase() === 'reservationdate')
  if (!keys.length) return null
  keys.forEach(key => query.delete(key))
  return query.size ? '?' + query.toString() : ''
}
