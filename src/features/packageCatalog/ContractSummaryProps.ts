import type { PackageVersionSummary } from './PackageVersionSummary'

export type ContractSummaryProps = {
  startDate: string
  endDate: string
  amount: number | null
  packageVersion?: PackageVersionSummary
  addOns?: readonly string[]
}
