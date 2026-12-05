import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useTranslation } from 'react-i18next'
import { Moon, Sun, Minus } from 'lucide-react'
import { OrderItemCancellationDialog } from '../src/features/orders/OrderItemCancellationDialog'
import { i18n, changeLanguage } from '../src/shared/i18n/i18n'
import { Button } from '../src/shared/ui/Button'
import '../src/styles/tokens.css'
import '../src/styles/globals.css'
import '../src/styles/dark-theme.css'

function Preview() {
  useTranslation()
  const [visible, setVisible] = useState(true)
  const [preparing, setPreparing] = useState(false)
  const [dark, setDark] = useState(false)
  const order = { id: 501, restaurantId: 1, tableSessionId: 11, statusId: preparing ? 2003 : 2002, canCancel: !preparing, canRequestCancellation: preparing, cancellationRequest: null,
    items: [{ id: 101, name: 'Çay', quantity: 3, cancelledQuantity: 1 }, { id: 102, name: 'Americano', quantity: 2, cancelledQuantity: 0 }, { id: 103, name: 'Şokoladlı tort', quantity: 1, cancelledQuantity: 1 }] }
  return <main className="page" style={{ padding: 24 }}><header style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}><strong>ECafe · Demo</strong><select aria-label="Language" value={i18n.language} onChange={event => void changeLanguage(event.target.value as 'az' | 'en' | 'ru')}><option value="az">AZ</option><option value="en">EN</option><option value="ru">RU</option></select><Button type="button" variant="secondary" title={dark ? 'Light' : 'Dark'} onClick={() => { setDark(!dark); document.documentElement.dataset.theme = dark ? 'light' : 'dark' }}>{dark ? <Sun size={18} /> : <Moon size={18} />}</Button><label><input type="checkbox" checked={preparing} onChange={event => setPreparing(event.target.checked)} /> {i18n.t('ui.orderStatus.preparing')}</label><Button type="button" onClick={() => setVisible(true)}><Minus size={16} />{i18n.t('ui.itemCancel.action')}</Button></header>
    {visible ? <OrderItemCancellationDialog key={String(preparing)} order={order} pending={null} busy={false} error="" onClose={() => setVisible(false)} onConfirm={() => setVisible(false)} /> : null}
  </main>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Preview /></StrictMode>)
