export type PannellumViewer = {
  on: (name: string, listener: () => void) => PannellumViewer
  getYaw: () => number
  getPitch: () => number
  getHfov: () => number
  setYaw: (value: number, animated?: number | false) => PannellumViewer
  setPitch: (value: number, animated?: number | false) => PannellumViewer
  setHfov: (value: number, animated?: number | false) => PannellumViewer
  lookAt: (pitch: number, yaw: number, hfov: number, animated?: number | false) => PannellumViewer
  resize: () => PannellumViewer
  destroy: () => void
}
