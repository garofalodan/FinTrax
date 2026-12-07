/**
 * Real estate data model.
 *
 * Three kinds of records, each tied to a property by `propertyId`:
 *   - Property          : the building itself (address, purchase info, manager).
 *   - MonthlyCashFlow   : one row per property per month (income, expenses, mortgage).
 *   - BalanceSnapshot   : point-in-time value and loan balance (for equity / ROI later).
 *
 * Every monthly record remembers where its numbers came from (`source`), so
 * figures imported from a property manager's report can sit beside manual
 * entries and be re-imported without losing track of what was typed by hand.
 */

export type ID = string

export type PropertyType =
  | 'single-family'
  | 'multi-family'
  | 'condo'
  | 'townhouse'
  | 'commercial'
  | 'land'
  | 'other'

export interface Property {
  id: ID
  name: string
  address: string
  type: PropertyType
  units: number
  purchaseDate?: string // YYYY-MM-DD
  purchasePrice?: number
  /** Down payment + closing costs + initial repairs. Used for cash-on-cash ROI later. */
  cashInvested?: number
  propertyManager?: string
  notes?: string
  /** True for the placeholder properties added on first use. */
  isSample?: boolean
  createdAt: string // ISO timestamp
}

/** Line items on the cash flow sheet. Keys are stable; labels live in lib/cashflow.ts. */
export type IncomeCategory = 'rent' | 'otherIncome'

export type ExpenseCategory =
  | 'management'
  | 'repairs'
  | 'utilities'
  | 'propertyTax'
  | 'insurance'
  | 'hoa'
  | 'landscaping'
  | 'leasing'
  | 'otherExpense'

export type DebtCategory = 'mortgagePrincipal' | 'mortgageInterest'

export type LineItem = IncomeCategory | ExpenseCategory | DebtCategory

/** Where a month's numbers came from. */
export type DataSource = 'manual' | 'pm-report'

export interface MonthlyCashFlow {
  id: ID
  propertyId: ID
  month: string // YYYY-MM
  /** Amounts by line item. Missing keys mean "nothing entered". All values are positive dollars. */
  amounts: Partial<Record<LineItem, number>>
  source: DataSource
  /** For imports: e.g. the email subject / attachment file name the numbers came from. */
  sourceRef?: string
  notes?: string
  updatedAt: string
}

/** Market value and loan balance on a date. The Balance Sheet tab uses year-end (Dec 31) snapshots. */
export interface BalanceSnapshot {
  id: ID
  propertyId: ID
  date: string // YYYY-MM-DD
  marketValue: number
  loanBalance: number
  notes?: string
}

/** Everything the Real Estate section stores. */
export interface RealEstateData {
  properties: Property[]
  cashFlows: MonthlyCashFlow[]
  balances: BalanceSnapshot[]
  /** Set once the sample properties have been added, so they are not added again after being removed. */
  samplesSeeded?: boolean
}
