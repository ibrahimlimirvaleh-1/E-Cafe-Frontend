import type { PackageVersionSummary } from './PackageVersionSummary'
import type { ContractPricing } from './ContractPricing'

export type ContractSummaryProps = {
  startDate: string
  endDate: string
  amount: number | null
  pricing?: ContractPricing
  packageVersion?: PackageVersionSummary
  addOns?: readonly string[]
}
