import type {
  DebtCategory,
  ExpenseCategory,
  IncomeCategory,
  LedgerEntry,
  LineItem,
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

export type CategoryGroup = 'Income' | 'Operating expenses' | 'Mortgage'

/** Every line item with its group, in sheet order. */
export const ALL_ITEMS: { key: LineItem; label: string; group: CategoryGroup }[] = [
  ...INCOME_ITEMS.map((i) => ({ ...i, group: 'Income' as const })),
  ...EXPENSE_ITEMS.map((i) => ({ ...i, group: 'Operating expenses' as const })),
  ...DEBT_ITEMS.map((i) => ({ ...i, group: 'Mortgage' as const })),
]

export const categoryInfo = (key: LineItem) => ALL_ITEMS.find((i) => i.key === key) ?? ALL_ITEMS[0]

const round2 = (n: number) => Math.round(n * 100) / 100

/** Adds up ledger entries into totals by line item. */
export function amountsFromEntries(entries: LedgerEntry[]): Partial<Record<LineItem, number>> {
  const out: Partial<Record<LineItem, number>> = {}
  for (const e of entries) out[e.category] = round2((out[e.category] ?? 0) + e.amount)
  return out
}

/** The 12 month keys (YYYY-MM) of a calendar year. */
export function monthsOfYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
}

export const MONTH_LABELS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]
