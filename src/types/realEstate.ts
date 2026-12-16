/**
 * Real estate data model.
 *
 * Three kinds of records, each tied to a property by `propertyId`:
 *   - Property        : the building itself (address, purchase info, manager).
 *   - LedgerEntry     : one money movement (rent received, a repair bill, a mortgage payment).
 *                       The ledger is the single source of truth: the Cash Flow sheet,
 *                       summaries and ROI are all totals of ledger entries.
 *   - BalanceSnapshot : point-in-time market value and loan balance (for equity / ROI).
 *   - Loan            : a fixed-rate mortgage. Its amortization schedule is calculated from
 *                       these terms, so nothing per-payment needs to be stored.
 *
 * Every entry remembers where it came from (`source`), so lines imported from a
 * property manager's report can sit beside manual entries and be re-imported
 * without touching what was typed by hand.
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

/**
 * Where a number came from.
 *   manual    : added on the Ledger tab
 *   sheet     : typed into a Cash Flow sheet cell (stored as a balancing ledger entry)
 *   pm-report : imported from a property manager's monthly report
 */
export type DataSource = 'manual' | 'sheet' | 'pm-report'

export interface LedgerEntry {
  id: ID
  propertyId: ID
  date: string // YYYY-MM-DD
  category: LineItem
  /** Positive dollars in the category's normal direction (rent received, bill paid). Negative for refunds/credits. */
  amount: number
  description: string
  payee?: string
  source: DataSource
  /** For imports: e.g. the report file name the line came from. */
  sourceRef?: string
  createdAt: string
}

/**
 * Older format (before the ledger): one row of totals per property per month.
 * Still accepted when restoring a backup; converted to ledger entries on load.
 */
export interface MonthlyCashFlow {
  id: ID
  propertyId: ID
  month: string // YYYY-MM
  amounts: Partial<Record<LineItem, number>>
  source: 'manual' | 'pm-report'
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

/** A fixed-rate, fully amortizing mortgage. */
export interface Loan {
  id: ID
  propertyId: ID
  /** e.g. "First mortgage" */
  name: string
  lender?: string
  originalPrincipal: number
  /** Yearly rate as a decimal: 0.03625 for 3.625% */
  annualRate: number
  termMonths: number
  /** Date of payment #1, YYYY-MM-DD */
  firstPaymentDate: string
  /** Taxes/insurance collected with each payment (0 if none) */
  monthlyEscrow: number
  notes?: string
  createdAt: string
}

/**
 * Debt service coverage ratio for one passive (syndicated) investment in one month,
 * e.g. from a sponsor's monthly executive summary. NOI ÷ debt service.
 */
export interface InvestmentDscr {
  /** Matches an id in lib/mckennaInvestments.ts */
  investmentId: string
  month: string // YYYY-MM
  dscr: number
}

/**
 * Numbers read from one monthly investor report by the McKenna tab's "Refresh from Gmail" button.
 * Empty fields could not be read from that report.
 */
export interface InvestmentReport {
  /** Matches an id in lib/mckennaInvestments.ts */
  investmentId: string
  month: string // YYYY-MM
  dscr?: number
  /** Current loan amount. */
  loan?: number
  /** Trailing 12-month NOI (sum of the monthly figures in the report). */
  noi?: number
  /** Earliest current loan maturity, YYYY-MM. */
  maturity?: string
  /** Latest maturity if every extension is used, YYYY-MM. */
  fullyExtended?: string
  /** Email subject the report came from. */
  source?: string
  fetchedAt: string
}

/** Everything the Real Estate section stores. */
export interface RealEstateData {
  properties: Property[]
  ledger: LedgerEntry[]
  balances: BalanceSnapshot[]
  loans: Loan[]
  /** DSCR by month for passive investments (McKenna Capital tab). */
  investmentDscr?: InvestmentDscr[]
  /** Monthly investor report figures fetched from Gmail (McKenna Investments tab). */
  investmentReports?: InvestmentReport[]
  /** Set once the sample properties have been added, so they are not added again after being removed. */
  samplesSeeded?: boolean
}
