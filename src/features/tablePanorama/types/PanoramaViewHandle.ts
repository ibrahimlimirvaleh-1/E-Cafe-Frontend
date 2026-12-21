export type PanoramaViewHandle = {
  move: (yaw: number, pitch: number) => void
  zoom: (direction: number) => void
  reset: () => void
}
