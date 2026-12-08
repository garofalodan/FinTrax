import type { Loan } from '../types/realEstate'

export interface ScheduleRow {
  number: number
  date: string // YYYY-MM-DD
  beginningBalance: number
  /** Principal + interest */
  payment: number
  interest: number
  principal: number
  escrow: number
  /** Payment + escrow: what leaves the bank account */
  totalPayment: number
  endingBalance: number
  /**
   * Payoff return: a year of principal + interest payments divided by the
   * principal still owed after this payment. It is the yearly return you would
   * "earn" by paying the loan off now. Undefined once the loan is paid off.
   */
  payoffReturn?: number
}

/** Yearly P&I divided by the remaining principal. */
export const payoffReturn = (monthlyPI: number, remaining: number) =>
  remaining > 0.005 ? (monthlyPI * 12) / remaining : undefined

/** Standard monthly payment (principal + interest) for a fixed-rate loan. */
export function monthlyPayment(principal: number, annualRate: number, termMonths: number): number {
  const r = annualRate / 12
  if (termMonths <= 0) return 0
  if (r === 0) return principal / termMonths
  return (principal * r) / (1 - Math.pow(1 + r, -termMonths))
}

/** Adds whole months to a YYYY-MM-DD date, keeping the day where the month allows. */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number)
  const total = y * 12 + (m - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`
}

/**
 * The full payment-by-payment schedule. Amounts are kept unrounded (as a
 * spreadsheet does) and rounded only for display.
 */
export function schedule(loan: Loan): ScheduleRow[] {
  const payment = monthlyPayment(loan.originalPrincipal, loan.annualRate, loan.termMonths)
  const r = loan.annualRate / 12
  const rows: ScheduleRow[] = []
  let balance = loan.originalPrincipal
  for (let i = 0; i < loan.termMonths; i++) {
    const interest = balance * r
    // The last payment clears whatever is left, so rounding never leaves a stray balance.
    const principal = i === loan.termMonths - 1 ? balance : payment - interest
    const ending = balance - principal
    const endingBalance = Math.abs(ending) < 0.005 ? 0 : ending
    rows.push({
      number: i + 1,
      date: addMonths(loan.firstPaymentDate, i),
      beginningBalance: balance,
      payment: principal + interest,
      interest,
      principal,
      escrow: loan.monthlyEscrow,
      totalPayment: principal + interest + loan.monthlyEscrow,
      endingBalance,
      payoffReturn: payoffReturn(payment, endingBalance),
    })
    balance = ending
  }
  return rows
}

/** Loan balance after every payment due on or before `date` (YYYY-MM-DD). */
export function balanceOn(rows: ScheduleRow[], date: string): number {
  if (rows.length === 0) return 0
  let balance = rows[0].beginningBalance
  for (const row of rows) {
    if (row.date > date) break
    balance = row.endingBalance
  }
  return balance
}

export interface YearSummary {
  year: number
  payments: number
  interest: number
  principal: number
  escrow: number
  totalPayment: number
  endingBalance: number
  /** Payoff return at year end. */
  payoffReturn?: number
}

export function yearlySummary(rows: ScheduleRow[]): YearSummary[] {
  const byYear = new Map<number, YearSummary>()
  for (const row of rows) {
    const year = Number(row.date.slice(0, 4))
    const s = byYear.get(year) ?? {
      year,
      payments: 0,
      interest: 0,
      principal: 0,
      escrow: 0,
      totalPayment: 0,
      endingBalance: 0,
    }
    s.payments += 1
    s.interest += row.interest
    s.principal += row.principal
    s.escrow += row.escrow
    s.totalPayment += row.totalPayment
    s.endingBalance = row.endingBalance
    s.payoffReturn = row.payoffReturn
    byYear.set(year, s)
  }
  return [...byYear.values()]
}
