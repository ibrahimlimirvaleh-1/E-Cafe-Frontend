const MINIMUM_STEP = 0.000001

export function monthlyReportScale(amounts: readonly (number | null)[]) {
  let low = 0, high = 0
  for (const amount of amounts) {
    if (amount === null) continue
    low = Math.min(low, amount)
    high = Math.max(high, amount)
  }
  if (low === high) high = 1

  const targetStep = Math.max((high - low) / 4, MINIMUM_STEP)
  const magnitude = 10 ** Math.floor(Math.log10(targetStep))
  const step = ([1, 2, 2.5, 5, 10].find(unit => unit * magnitude >= targetStep) ?? 10) * magnitude
  const first = Math.floor(low / step), last = Math.ceil(high / step)
  const position = (amount: number) => (last - amount / step) / (last - first) * 100
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (last - index) * step)
  return { ticks, position, zero: position(0) }
}
