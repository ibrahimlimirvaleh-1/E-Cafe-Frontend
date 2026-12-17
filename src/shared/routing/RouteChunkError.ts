export class RouteChunkError extends Error {
  constructor() { super('Route chunk unavailable'); this.name = 'RouteChunkError' }
}
