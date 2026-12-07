import type {
  DebtCategory,
  ExpenseCategory,
  IncomeCategory,
  LineItem,
  MonthlyCashFlow,
} from '../types/realEstate'

export const INCOME_ITEMS: { key: IncomeCategory; label: string }[] = [
  { key: 'rent', label: 'Rent' },
  { key: 'otherIncome', label: 'Other income (fees, etc.)' },
]

export const EXPENSE_ITEMS: { key: ExpenseCategory; label: string }[] = [
  { key: 'management', label: 'Management fees' },
  { key: 'repairs', label: 'Repairs & maintenance' },
  { key: 'utilities', label: 'Utilities' },
  { key: 'propertyTax', label: 'Property tax' },
  { key: 'insurance', label: 'Insurance' },
  { key: 'hoa', label: 'HOA dues' },
  { key: 'landscaping', label: 'Landscaping / snow' },
  { key: 'leasing', label: 'Leasing / turnover' },
  { key: 'otherExpense', label: 'Other expenses' },
]

export const DEBT_ITEMS: { key: DebtCategory; label: string }[] = [
  { key: 'mortgagePrincipal', label: 'Mortgage principal' },
  { key: 'mortgageInterest', label: 'Mortgage interest' },
]

export interface CashFlowTotals {
  income: number
  operatingExpenses: number
  /** Net operating income: income minus operating expenses (before the mortgage). */
  noi: number
  debtService: number
  /** What actually lands in your pocket: NOI minus mortgage payments. */
  netCashFlow: number
  /** Principal paid builds equity; useful for total-return ROI later. */
  principalPaid: number
}

const sum = (amounts: Partial<Record<LineItem, number>>, keys: { key: LineItem }[]) =>
  keys.reduce((total, { key }) => total + (amounts[key] ?? 0), 0)

export function totalsFor(amounts: Partial<Record<LineItem, number>>): CashFlowTotals {
  const income = sum(amounts, INCOME_ITEMS)
  const operatingExpenses = sum(amounts, EXPENSE_ITEMS)
  const debtService = sum(amounts, DEBT_ITEMS)
  const noi = income - operatingExpenses
  return {
    income,
    operatingExpenses,
    noi,
    debtService,
    netCashFlow: noi - debtService,
    principalPaid: amounts.mortgagePrincipal ?? 0,
  }
}

/** Adds up a set of months into one combined set of amounts. */
export function combineAmounts(rows: MonthlyCashFlow[]): Partial<Record<LineItem, number>> {
  const out: Partial<Record<LineItem, number>> = {}
  for (const row of rows) {
    for (const [key, value] of Object.entries(row.amounts) as [LineItem, number][]) {
      out[key] = (out[key] ?? 0) + value
    }
  }
  return out
}

/** The 12 month keys (YYYY-MM) of a calendar year. */
export function monthsOfYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
}

export const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]
