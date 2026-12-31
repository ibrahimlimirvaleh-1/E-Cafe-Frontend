import qrcode from 'qrcode-generator'
import { useMemo } from 'react'

const quietZone = 4

// Separate QR modules from the four-module quiet zone and use high error correction for the mark.
function createMatrix(url: string) {
  const qr = qrcode(0, 'H')
  qr.addData(url)
  qr.make()
  const size = qr.getModuleCount()
  const modules: string[] = []
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      if (qr.isDark(row, column)) modules.push(`M${column + quietZone} ${row + quietZone}h1v1h-1z`)
    }
  }
  return { size: size + quietZone * 2, path: modules.join('') }
}

export function PublicPackageQr({ url, label }: { url: string; label: string }) {
  const { size, path } = useMemo(() => createMatrix(url), [url])

  return (
    <div className="restaurant-sales__qr">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        <rect width={size} height={size} fill="white" />
        <path d={path} fill="black" shapeRendering="crispEdges" />
      </svg>
      <img className="restaurant-sales__qr-mark" src="/brand/ecafe-mark-light-v9.svg" width="296" height="176" alt="" />
    </div>
  )
}
