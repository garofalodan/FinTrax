/**
 * Passive multifamily investments held through McKenna Capital (sponsor: Rise48 Equity).
 *
 * DSCR and loan maturity come from page 3 ("Executive Summary") of each monthly
 * investor report linked from McKenna Capital's "<Property> <Month> 2026 Update" emails.
 * DSCR there is trailing-12-month (T12) as of month end. Each new month can be typed
 * into the McKenna Capital tab; edits are saved with the rest of the Real Estate data.
 *
 * From November 2026 on, the tab's "Refresh from Gmail" button fetches each month's reports and saves
 * their DSCR, loan amount, T12 NOI and maturities (`InvestmentReport`); those win over the values here.
 * Update `loanNote` in this file when a loan is extended or refinanced.
 */

import type { InvestmentReport } from '../types/realEstate'

export interface McKennaInvestment {
  id: string
  name: string
  location: string
  /** Current loan maturity, YYYY-MM. For a portfolio with several loans, the earliest. */
  maturity: string
  /** Latest maturity if all extension options are used, YYYY-MM. */
  fullyExtended?: string
  /** Short explanation shown under the maturity date. */
  loanNote: string
  /** DSCR by month (YYYY-MM) as printed in the investor reports. */
  reported: Record<string, number>
  /**
   * T12 NOI and current loan amount by month, from pages 6 and 7 of each investor report
   * (page 7 charts monthly NOI; the 12 months are summed here). Used for debt yield.
   */
  debtYieldInputs: Record<string, { noi: number; loan: number }>
  /** Dan's investment by share class, from the "REI MC" sheet of his spreadsheet. */
  invested: InvestedAmount[]
  /**
   * Original investment by share class, when it differs from `invested` (the final amount).
   * Broadway and Encore were 1031 exchanges (from Rise on Peoria and Rise on Thomas) that started at $50,000 each.
   */
  original?: InvestedAmount[]
}

export interface InvestedAmount {
  shareClass: 'A' | 'B'
  amount: number
  date: string
}

const sum = (amounts: InvestedAmount[]) => amounts.reduce((total, i) => total + i.amount, 0)

/** Final invested amount across share classes. */
export function investedTotal(investment: McKennaInvestment): number {
  return sum(investment.invested)
}

/** Original invested amount across share classes (same as final unless `original` is set). */
export function originalTotal(investment: McKennaInvestment): number {
  return sum(investment.original ?? investment.invested)
}

/** The three most recent months with investor reports (October 2026 reports arrived Dec 3, 2026). */
export const DSCR_MONTHS = ['2026-08', '2026-09', '2026-10']

/** Monthly reports that were not in Gmail, by investment id → months. */
export const MISSING_REPORTS: Record<string, string[]> = {
  'phoenix-portfolio': ['2026-09'],
}

const PORTFOLIO_REFI =
  'Refinanced Nov 3, 2026 into a 23-property $598.5M portfolio loan (Nomura senior + Starwood mezz), interest-only, 2-year initial term plus three 1-year extensions. October DSCR still reflects the prior loan.'

export const MCKENNA_INVESTMENTS: McKennaInvestment[] = [
  {
    id: 'the-meadows',
    name: 'Rise at The Meadows',
    location: 'Glendale, AZ',
    maturity: '2028-11',
    fullyExtended: '2031-11',
    loanNote: PORTFOLIO_REFI,
    reported: { '2026-08': 1.46, '2026-09': 1.43, '2026-10': 1.46 },
    debtYieldInputs: {
      '2026-08': { noi: 1150447, loan: 14756777 },
      '2026-09': { noi: 1123995, loan: 14794537 },
      '2026-10': { noi: 1145488, loan: 15887530 },
    },
    invested: [{ shareClass: 'A', amount: 50000, date: '2022-08' }, { shareClass: 'B', amount: 50000, date: '2022-08' }],
  },
  {
    id: 'oak-creek',
    name: 'Rise Oak Creek',
    location: 'Bedford, TX',
    maturity: '2028-11',
    fullyExtended: '2031-11',
    loanNote: PORTFOLIO_REFI,
    reported: { '2026-08': 1.43, '2026-09': 1.44, '2026-10': 1.38 },
    debtYieldInputs: {
      '2026-08': { noi: 1220522, loan: 17910777 },
      '2026-09': { noi: 1239327, loan: 17843932 },
      '2026-10': { noi: 1249835, loan: 18740498 },
    },
    invested: [{ shareClass: 'B', amount: 100000, date: '2023-05' }],
  },
  {
    id: 'bedford-lake',
    name: 'Rise Bedford Lake',
    location: 'Bedford, TX',
    maturity: '2028-11',
    fullyExtended: '2031-11',
    loanNote: PORTFOLIO_REFI,
    reported: { '2026-08': 1.28, '2026-09': 1.22, '2026-10': 1.17 },
    debtYieldInputs: {
      '2026-08': { noi: 2551502, loan: 31463451 },
      '2026-09': { noi: 2531584, loan: 31547804 },
      '2026-10': { noi: 2517313, loan: 33298298 },
    },
    invested: [{ shareClass: 'B', amount: 100000, date: '2023-04' }],
  },
  {
    id: 'highland-park',
    name: 'Rise Highland Park',
    location: 'Dallas, TX',
    maturity: '2027-09',
    fullyExtended: '2029-09',
    loanNote: 'Matures September 2027, with an extension option through September 2029.',
    reported: { '2026-08': 1.04, '2026-09': 1.1, '2026-10': 1.11 },
    debtYieldInputs: {
      '2026-08': { noi: 811849, loan: 16687587 },
      '2026-09': { noi: 873172, loan: 16575202 },
      '2026-10': { noi: 894504, loan: 16557940 },
    },
    invested: [{ shareClass: 'B', amount: 50000, date: '2024-08' }],
  },
  {
    id: 'parkside',
    name: 'Rise Parkside',
    location: 'Glendale, AZ',
    maturity: '2027-10',
    loanNote:
      'Harbor Group loan modified in September 2026: extended to October 2027 and converted to a 6.4% fixed rate (no rate cap needed).',
    reported: { '2026-08': 1.06, '2026-09': 1.03, '2026-10': 0.99 },
    debtYieldInputs: {
      '2026-08': { noi: 2803960, loan: 43466030 },
      '2026-09': { noi: 2737228, loan: 43509584 },
      '2026-10': { noi: 2697607, loan: 43695570 },
    },
    invested: [{ shareClass: 'B', amount: 100000, date: '2021-09' }],
  },
  {
    id: 'broadway',
    name: 'Rise Broadway',
    location: 'Mesa, AZ',
    maturity: '2028-11',
    fullyExtended: '2031-11',
    loanNote: PORTFOLIO_REFI,
    reported: { '2026-08': 0.96, '2026-09': 0.91, '2026-10': 0.86 },
    debtYieldInputs: {
      '2026-08': { noi: 3171718, loan: 65487428 },
      '2026-09': { noi: 3156046, loan: 65725170 },
      '2026-10': { noi: 3103296, loan: 68887863 },
    },
    invested: [{ shareClass: 'A', amount: 43776, date: '2022-05' }, { shareClass: 'B', amount: 43776, date: '2022-05' }],
    original: [{ shareClass: 'A', amount: 25000, date: '2022-05' }, { shareClass: 'B', amount: 25000, date: '2022-05' }],
  },
  {
    id: 'encore',
    name: 'Rise Encore',
    location: 'Phoenix, AZ',
    maturity: '2028-02',
    fullyExtended: '2030-02',
    loanNote:
      'Matures February 2028, with an extension option through February 2030 (per the October 2026 report; a September 2025 capital call email had said August 2029).',
    reported: { '2026-08': 0.89, '2026-09': 0.88, '2026-10': 0.87 },
    debtYieldInputs: {
      '2026-08': { noi: 3858469, loan: 75848185 },
      '2026-09': { noi: 3793851, loan: 75965167 },
      '2026-10': { noi: 3749160, loan: 76108748 },
    },
    invested: [{ shareClass: 'A', amount: 42954, date: '2022-07' }, { shareClass: 'B', amount: 42954, date: '2022-07' }],
    original: [{ shareClass: 'A', amount: 25000, date: '2022-07' }, { shareClass: 'B', amount: 25000, date: '2022-07' }],
  },
  {
    id: 'highland-meadows',
    name: 'Rise at Highland Meadows',
    location: 'Dallas, TX',
    maturity: '2027-09',
    loanNote:
      'Greystone extended the loan 12 months in September 2026 and waived the DSCR and debt yield covenants. The report says it matures September 2027; the Nov 30, 2026 email says the end of August 2027.',
    reported: { '2026-08': 0.86, '2026-09': 0.91, '2026-10': 0.83 },
    debtYieldInputs: {
      '2026-08': { noi: 1189411, loan: 24061880 },
      '2026-09': { noi: 1327629, loan: 24009637 },
      '2026-10': { noi: 1269651, loan: 23946323 },
    },
    invested: [{ shareClass: 'B', amount: 100000, date: '2023-01' }],
  },
  {
    id: 'country-club',
    name: 'Rise on Country Club',
    location: 'Mesa, AZ',
    maturity: '2027-04',
    fullyExtended: '2028-04',
    loanNote: 'Matures April 2027, with an extension option through April 2028.',
    reported: { '2026-08': 0.63, '2026-09': 0.63, '2026-10': 0.62 },
    debtYieldInputs: {
      '2026-08': { noi: 2169399, loan: 46542082 },
      '2026-09': { noi: 2153588, loan: 46784876 },
      '2026-10': { noi: 2115296, loan: 46355742 },
    },
    invested: [{ shareClass: 'A', amount: 50000, date: '2022-03' }, { shareClass: 'B', amount: 50000, date: '2022-03' }],
  },
  {
    id: 'phoenix-portfolio',
    name: 'Rise Phoenix Portfolio',
    location: 'Phoenix and Glendale, AZ',
    maturity: '2027-04',
    fullyExtended: '2028-05',
    loanNote:
      'Three loans: Rise Canyon West matures April 2027; Rise North Mountain and Rise at the Palms mature May 2027, each with an extension option through May 2028.',
    reported: { '2026-08': 0.64, '2026-10': 0.59 },
    debtYieldInputs: {
      '2026-08': { noi: 2416311, loan: 70176838 },
      '2026-10': { noi: 2283233, loan: 71109573 },
    },
    invested: [{ shareClass: 'A', amount: 100000, date: '2022-03' }, { shareClass: 'B', amount: 100000, date: '2022-03' }],
  },
]

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2027-08" → "Aug 2027" */
export const monthLabel = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`

/** Whole months from `today` (YYYY-MM-DD) to the maturity month. Negative once past. */
export function monthsUntil(maturity: string, today: string): number {
  const [y1, m1] = [Number(today.slice(0, 4)), Number(today.slice(5, 7))]
  const [y2, m2] = [Number(maturity.slice(0, 4)), Number(maturity.slice(5, 7))]
  return (y2 - y1) * 12 + (m2 - m1)
}

/**
 * How healthy a DSCR is. Lenders typically want 1.20–1.25x or more;
 * below 1.00x the property is not covering its debt payments from operations.
 */
/**
 * Debt yield = T12 NOI ÷ loan amount, as a percent. Lenders currently want roughly 9–9.5% to
 * refinance or extend on a single property; the Nov 2026 portfolio refinance was sized at 6.5%.
 */
export function debtYieldFor(
  investment: McKennaInvestment,
  month: string,
  reports: InvestmentReport[] = [],
): number | undefined {
  const inputs = debtYieldInputsFor(investment, month, reports)
  if (!inputs || inputs.loan <= 0) return undefined
  return (inputs.noi / inputs.loan) * 100
}

/** The report fetched from Gmail for one investment and month, if any. */
export function reportFor(reports: InvestmentReport[] = [], investmentId: string, month: string) {
  return reports.find((r) => r.investmentId === investmentId && r.month === month)
}

/** T12 NOI and loan amount for debt yield: a fetched report wins over the figures in this file. */
export function debtYieldInputsFor(
  investment: McKennaInvestment,
  month: string,
  reports: InvestmentReport[] = [],
): { noi: number; loan: number } | undefined {
  const r = reportFor(reports, investment.id, month)
  if (r?.noi !== undefined && r.loan !== undefined) return { noi: r.noi, loan: r.loan }
  return investment.debtYieldInputs[month]
}

/** The DSCR printed in the report: a fetched report wins over the figures in this file. */
export function reportedDscr(investment: McKennaInvestment, month: string, reports: InvestmentReport[] = []) {
  return reportFor(reports, investment.id, month)?.dscr ?? investment.reported[month]
}

/** Months with report data: the ones in this file plus any fetched from Gmail, oldest first. */
export function reportMonths(reports: InvestmentReport[] = []): string[] {
  return [...new Set([...DSCR_MONTHS, ...reports.map((r) => r.month)])].sort()
}

/**
 * Loan maturity to show: from the newest fetched report that has one (if newer than the data in
 * this file), otherwise from this file.
 */
export function loanTermsFor(
  investment: McKennaInvestment,
  reports: InvestmentReport[] = [],
): { maturity: string; fullyExtended?: string; fromReport?: string } {
  const latestInFile = DSCR_MONTHS[DSCR_MONTHS.length - 1]
  const newest = reports
    .filter((r) => r.investmentId === investment.id && r.maturity && r.month > latestInFile)
    .sort((a, b) => b.month.localeCompare(a.month))[0]
  if (newest?.maturity) {
    return { maturity: newest.maturity, fullyExtended: newest.fullyExtended, fromReport: newest.month }
  }
  return { maturity: investment.maturity, fullyExtended: investment.fullyExtended }
}

/** The month after `month` (YYYY-MM). */
export function nextMonth(month: string): string {
  const y = Number(month.slice(0, 4))
  const m = Number(month.slice(5, 7))
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** Refi bar Rise48 cited for Fannie Mae / Freddie Mac loans. */
export const DSCR_TARGET = 1.25
/** What the Nov 2026 portfolio loan was sized at. */
export const DEBT_YIELD_LOW = 6.5
/** What lenders want to extend or refinance a single property. */
export const DEBT_YIELD_TARGET = 9

export function debtYieldLevel(pct: number): 'bad' | 'watch' | 'ok' {
  if (pct < DEBT_YIELD_LOW) return 'bad'
  if (pct < DEBT_YIELD_TARGET) return 'watch'
  return 'ok'
}

export function dscrLevel(dscr: number): 'bad' | 'watch' | 'ok' {
  if (dscr < 1) return 'bad'
  if (dscr < DSCR_TARGET) return 'watch'
  return 'ok'
}

/** Accepts "1.18", "1.18x" or "118%". Returns undefined for blank, null for junk. */
export function parseDscr(input: string): number | undefined | null {
  const t = input.trim().toLowerCase()
  if (t === '') return undefined
  const percent = t.endsWith('%')
  const cleaned = t.replace(/[x%\s]/g, '')
  if (!/^\d*\.?\d+$/.test(cleaned)) return null
  const n = Number(cleaned)
  return Math.round((percent ? n / 100 : n) * 100) / 100
}

/** The DSCR to show: a value typed on the tab wins over the reported one. */
export function dscrFor(
  investment: McKennaInvestment,
  month: string,
  edits: { investmentId: string; month: string; dscr: number }[] = [],
  reports: InvestmentReport[] = [],
): { value?: number; edited: boolean } {
  const edit = edits.find((e) => e.investmentId === investment.id && e.month === month)
  if (edit) return { value: edit.dscr, edited: true }
  return { value: reportedDscr(investment, month, reports), edited: false }
}

/**
 * The month the button fetches: the newest fetched month while some investments are still missing
 * from it, otherwise the month after the newest data.
 */
export function defaultRefreshMonth(reports: InvestmentReport[] = []): string {
  const months = reportMonths(reports)
  const newest = months[months.length - 1]
  const fetchedNewest = reports.filter((r) => r.month === newest).length
  if (newest > DSCR_MONTHS[DSCR_MONTHS.length - 1] && fetchedNewest < MCKENNA_INVESTMENTS.length) return newest
  return nextMonth(newest)
}
