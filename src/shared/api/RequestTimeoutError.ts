export class RequestTimeoutError extends Error {
  constructor() { super('Request deadline exceeded'); this.name = 'RequestTimeoutError' }
}
