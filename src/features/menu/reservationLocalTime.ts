const minuteMs = 60_000
const minutesPerHour = 60
const dayMs = 24 * minutesPerHour * minuteMs

export function createReservationTimeFormatter(timeZone = 'Asia/Baku') {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'longOffset',
  })
}

export function getReservationLocalTime(formatter: Intl.DateTimeFormat, instant: number) {
  const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`,
    offset: parts.timeZoneName === 'GMT' ? '+00:00' : parts.timeZoneName.slice(3) }
}

export function readReservationInstant(value: string | null) {
  return value && /(?:Z|[+-]\d{2}:\d{2})$/i.test(value) ? Date.parse(value) : NaN
}

export function parseSeatingDeadline(value: string | null | undefined) {
  if (!value) return null
  const instant = readReservationInstant(value)
  return Number.isFinite(instant) ? instant : undefined
}

export function nextReservationLocalHour(formatter: Intl.DateTimeFormat, now: number) {
  const local = getReservationLocalTime(formatter, now)
  const minute = Number(local.time.slice(3))
  const next = Math.floor(now / minuteMs) * minuteMs + (minutesPerHour - minute) * minuteMs
  const slot = getReservationLocalTime(formatter, next)
  return { ...slot, instant: `${slot.date}T${slot.time}:00${slot.offset}` }
}

export function buildReservationInstant(
  formatter: Intl.DateTimeFormat,
  date: string,
  time: string,
  preferredInstant: string | null,
) {
  const wallTime = `${date}T${time}`
  const nominal = Date.parse(`${wallTime}:00Z`)
  if (!Number.isFinite(nominal) || new Date(nominal).toISOString().slice(0, 16) !== wallTime) return null
  const matches = (instant: number) => {
    if (!Number.isFinite(instant)) return false
    const local = getReservationLocalTime(formatter, instant)
    return local.date === date && local.time === time
  }
  // A restored time can be the second occurrence of a repeated DST hour.
  if (preferredInstant && matches(readReservationInstant(preferredInstant))) return preferredInstant

  // Check both sides of a clock change and round-trip the wall time before sending it.
  const candidates = [nominal - dayMs, nominal + dayMs].map(instant =>
    `${wallTime}:00${getReservationLocalTime(formatter, instant).offset}`)
  return candidates
    .filter(candidate => matches(Date.parse(candidate)))
    .sort((left, right) => Date.parse(left) - Date.parse(right))[0] ?? null
}
