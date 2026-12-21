export type PanoramaViewTarget = {
  key: string
  restaurantName: string
  tableName: string
  current: () => boolean
  load: (signal: AbortSignal) => Promise<Blob>
}
