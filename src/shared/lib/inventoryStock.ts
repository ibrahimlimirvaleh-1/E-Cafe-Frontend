import type { InventoryItem, LookupItem } from '../../entities/types'

export function isStockDecrease(type: LookupItem | undefined, id: number) {
  const code = type?.code.toLowerCase()
  return code ? ['manualdecrease', 'orderconsumption', 'waste'].includes(code) : [3, 4, 5].includes(id)
}

const units: Record<string, { family: string; scale: number }> = {
  kg: { family: 'mass', scale: 1000 }, g: { family: 'mass', scale: 1 },
  l: { family: 'volume', scale: 1000 }, ml: { family: 'volume', scale: 1 },
  pcs: { family: 'count', scale: 1 },
}

export function availableMovementQuantity(item: InventoryItem, requestedUnitId: number, lookups: LookupItem[]) {
  const available = Math.max(0, item.quantityAvailable)
  let converted: number
  if (requestedUnitId === item.unitId) converted = available
  else {
    const stockCode = item.unitCode || lookups.find(unit => unit.id === item.unitId)?.code || ''
    const source = units[stockCode.toLowerCase()]
    const target = units[lookups.find(unit => unit.id === requestedUnitId)?.code.toLowerCase() || '']
    // Unknown/incompatible unit conversions remain server-authoritative.
    if (!source || !target || source.family !== target.family) return undefined
    converted = available * source.scale / target.scale
  }
  if (!Number.isFinite(converted)) return undefined
  const scaled = converted * 1_000_000, nearest = Math.round(scaled)
  // Do not round a sub-micro-unit balance up into spendable stock.
  return (Math.abs(scaled - nearest) < 0.0000001 ? nearest : Math.floor(scaled)) / 1_000_000
}
