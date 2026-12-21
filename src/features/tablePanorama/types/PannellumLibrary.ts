import type { PannellumViewer } from './PannellumViewer'

export type PannellumLibrary = {
  viewer: (container: HTMLElement, config: Record<string, unknown>) => PannellumViewer
}
