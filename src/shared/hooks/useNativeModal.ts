import { useLayoutEffect, useRef } from 'react'
import type { RefObject } from 'react'

const openModals = new Set<HTMLDialogElement>()
let previousOverflow = ''

export function useNativeModal(focusFallback?: RefObject<HTMLElement | null>) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const opener = document.activeElement
    const parent = opener?.closest<HTMLDialogElement>('dialog[open]')
    dialog.showModal()
    if (!openModals.size) previousOverflow = document.body.style.overflow
    openModals.add(dialog)
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      openModals.delete(dialog)
      if (!openModals.size) document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
      if (focusFallback && parent) {
        // The opener may be removed later in the same commit as this dialog.
        queueMicrotask(() => {
          if (opener?.isConnected || !parent.open || Array.from(openModals).at(-1) !== parent) return
          const target = focusFallback.current
          const active = document.activeElement
          if (target?.isConnected && parent.contains(target) &&
            (!active || active === document.body || parent.contains(active))) target.focus({ preventScroll: true })
        })
      }
    }
  }, [focusFallback])
  return ref
}
