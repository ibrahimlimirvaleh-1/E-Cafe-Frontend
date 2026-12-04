import { useTranslation } from 'react-i18next'
import type { InventoryItem } from '../../entities/types'
import { formatInventoryQuantity, inventoryUnitLabel } from '../../shared/lib/inventoryFormatting'
import './inventory-stock.css'

export function InventoryQuantities({ item }: { item: InventoryItem }) {
  const { t } = useTranslation()
  return <span className="inventory-quantities">
    {([['physical', item.quantityOnHand], ['reserved', item.quantityReserved], ['available', item.quantityAvailable]] as const).map(([key, amount]) => <span className={`inventory-quantity inventory-quantity-${key}`} key={key} data-empty={key === 'available' && amount <= 0 && item.quantityReserved > 0 ? 'true' : undefined}>
      <small>{t(`ui.stockReservation.${key}`)}</small>
      <strong>{formatInventoryQuantity(amount, amount < 0)} {inventoryUnitLabel(item.unitCode, item.unitName)}</strong>
    </span>)}
  </span>
}
