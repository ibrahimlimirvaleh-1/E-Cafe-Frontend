import { useState } from 'react'
import { Map } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FloorPlanDialog } from './FloorPlanDialog'
import type { FloorPlanDialogProps } from './FloorPlanDialogProps'

export function FloorPlanEntry({ target }: { target: (Omit<FloorPlanDialogProps, 'close'> & { key: string }) | null }) {
  if (!target) return null
  const { key, ...dialogProps } = target
  return <OpenableFloorPlan key={key} {...dialogProps} />
}

function OpenableFloorPlan(dialogProps: Omit<FloorPlanDialogProps, 'close'>) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return <>
    <button className="ui-button ui-button-secondary floor-plan-entry" type="button" aria-haspopup="dialog" onClick={event => {
      event.currentTarget.focus({ preventScroll: true })
      setOpen(true)
    }}><Map size={17} aria-hidden="true" />{t('ui.floorPlan.open')}</button>
    {open ? <FloorPlanDialog {...dialogProps} close={() => setOpen(false)} /> : null}
  </>
}
