import type { PannellumLibrary } from './types/PannellumLibrary'

let pending: Promise<PannellumLibrary> | null = null

export function loadPanoramaLibrary(): Promise<PannellumLibrary> {
  if (pending) return pending
  pending = new Promise<PannellumLibrary>((resolve, reject) => {
    const base = `${import.meta.env.BASE_URL}vendor/pannellum/2.5.7/`
    const style = document.createElement('link'), script = document.createElement('script')
    let loaded = 0, settled = false
    const timer = window.setTimeout(() => fail(), 30_000)
    const fail = () => {
      if (settled) return
      settled = true; clearTimeout(timer); style.remove(); script.remove(); reject(Error('Panorama library unavailable'))
    }
    const ready = () => {
      if (settled || ++loaded !== 2) return
      const library = (window as unknown as { pannellum?: PannellumLibrary }).pannellum
      if (typeof library?.viewer !== 'function') { fail(); return }
      settled = true; clearTimeout(timer); resolve(library)
    }
    style.rel = 'stylesheet'; style.href = `${base}pannellum.css`; style.onload = ready; style.onerror = fail
    script.src = `${base}pannellum.js`; script.async = true; script.onload = ready; script.onerror = fail
    document.head.append(style, script)
  }).catch(error => { pending = null; throw error })
  return pending
}
