export type ContractQuoteRequest = {
  packageVersionId: number
  startDate: string
  endDate: string
  panoramaAgreed: boolean
  panoramaCaptureFee?: number
  contractId?: number
}
