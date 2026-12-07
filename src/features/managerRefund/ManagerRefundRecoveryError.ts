export class ManagerRefundRecoveryError extends Error {
  readonly code: 'invalid' | 'busy' | 'unsupported'
  constructor(code: 'invalid' | 'busy' | 'unsupported') {
    super(code)
    this.code = code
    this.name = 'ManagerRefundRecoveryError'
  }
}
