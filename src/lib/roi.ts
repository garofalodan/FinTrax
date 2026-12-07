import type { BalanceSnapshot, ID, Property, RealEstateData } from '../types/realEstate'
import { combineAmounts, totalsFor, type CashFlowTotals } from './cashflow'

export const yearEndDate = (year: number) => `${year}-12-31`

export function balanceAt(
  balances: BalanceSnapshot[],
  propertyId: ID,
  year: number,
): BalanceSnapshot | undefined {
  const date = yearEndDate(year)
  return balances.find((b) => b.propertyId === propertyId && b.date === date)
}

/** Cash flow totals for a set of properties over a set of years. */
export function cashFlowTotals(data: RealEstateData, propertyIds: ID[], years: number[]): CashFlowTotals {
  const ids = new Set(propertyIds)
  const prefixes = years.map((y) => `${y}-`)
  const rows = data.cashFlows.filter((c) => ids.has(c.propertyId) && prefixes.some((p) => c.month.startsWith(p)))
  return totalsFor(combineAmounts(rows))
}

export interface RoiResult {
  cashInvested?: number
  noi: number
  netCashFlow: number
  /** Average yearly net cash flow divided by cash invested. */
  cashOnCash?: number
  /** Average yearly NOI divided by market value at the end of the period (or purchase price). */
  capRate?: number
  principalPaid: number
  /** Change in market value over the period (for a group: the properties where it is known). */
  appreciation?: number
  /** Net cash flow + principal paid + appreciation. */
  totalReturn: number
  /** Total return divided by cash invested. */
  totalRoi?: number
  endValue?: number
  endLoan?: number
  equity?: number
}

/**
 * Return on investment for one property (or a group, when `properties` has several)
 * over the selected years. Market values come from the Balance Sheet tab's year-end
 * numbers; when the year before the period has no value, the purchase price is used.
 */
export function roiFor(data: RealEstateData, properties: Property[], years: number[]): RoiResult {
  const sorted = [...years].sort((a, b) => a - b)
  const yearCount = Math.max(1, sorted.length)
  const firstYear = sorted[0]
  const lastYear = sorted[sorted.length - 1]
  const totals = cashFlowTotals(data, properties.map((p) => p.id), sorted)

  let cashInvested: number | undefined
  let endValue: number | undefined
  let endLoan: number | undefined
  let appreciation: number | undefined
  let equity: number | undefined
  let valueKnownForAll = true

  for (const p of properties) {
    if (p.cashInvested !== undefined) cashInvested = (cashInvested ?? 0) + p.cashInvested

    const end = balanceAt(data.balances, p.id, lastYear)
    if (end) {
      endValue = (endValue ?? 0) + end.marketValue
      endLoan = (endLoan ?? 0) + end.loanBalance
      equity = (equity ?? 0) + end.marketValue - end.loanBalance
    } else {
      valueKnownForAll = false
    }

    const startValue = balanceAt(data.balances, p.id, firstYear - 1)?.marketValue ?? p.purchasePrice
    if (end && startValue !== undefined) appreciation = (appreciation ?? 0) + end.marketValue - startValue
  }

  if (!valueKnownForAll) {
    endValue = undefined
    endLoan = undefined
  }

  const capBase = endValue ?? sumIfAll(properties.map((p) => p.purchasePrice))
  const totalReturn = totals.netCashFlow + totals.principalPaid + (appreciation ?? 0)

  return {
    cashInvested,
    noi: totals.noi,
    netCashFlow: totals.netCashFlow,
    cashOnCash: cashInvested ? totals.netCashFlow / yearCount / cashInvested : undefined,
    capRate: capBase ? totals.noi / yearCount / capBase : undefined,
    principalPaid: totals.principalPaid,
    appreciation,
    totalReturn,
    totalRoi: cashInvested ? totalReturn / cashInvested : undefined,
    endValue,
    endLoan,
    equity,
  }
}

function sumIfAll(values: (number | undefined)[]): number | undefined {
  if (values.length === 0 || values.some((v) => v === undefined)) return undefined
  return values.reduce<number>((a, b) => a + (b ?? 0), 0)
}
