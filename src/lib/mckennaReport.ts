/**
 * Reads the numbers FinTrax needs from a Rise48 Equity monthly investor report (the
 * "View Executive Summary Report" PDF linked from McKenna Capital's "<Property> <Month> <Year> Update"
 * emails). Every report uses the same PowerPoint template:
 *
 *   - "PROPERTY SUMMARY" page: a label/value table with Current Loan Amount, Current Loan Maturity,
 *     Extended Loan Maturity and T12 Debt Service Coverage Ratio. Portfolios list one maturity per
 *     property ("Canyon West: Apr 2027").
 *   - "T12 PROPERTY PERFORMANCE" page: a chart with the NOI for each of the last 12 months printed
 *     as data labels ("$150,834") above month ticks ("Oct-26").
 *   - "EXECUTIVE SUMMARY" page: "DSCR: 0.62x" (used only if the table's DSCR can't be read).
 *
 * This file has no PDF code: it works on positioned text items, so it can be tested without PDFs.
 */

/** One piece of text on a page. x and y are in PDF points, y measured from the top of the page. */
export interface TextItem {
  str: string
  x: number
  y: number
  width: number
}

export interface ParsedReport {
  dscr?: number
  /** Current loan amount in dollars. */
  loan?: number
  /** Sum of the 12 monthly NOI figures. */
  noi?: number
  /** The 12 monthly NOI figures, oldest first. */
  noiByMonth?: number[]
  /** Earliest current maturity, YYYY-MM. */
  maturity?: string
  /** Latest maturity if every extension is used, YYYY-MM. */
  fullyExtended?: string
  /** What could not be read, in plain words. */
  problems: string[]
}

const MONTH_NAMES = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_WORD = '(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?'

const monthIndex = (word: string) => MONTH_NAMES.indexOf(word.slice(0, 3).toLowerCase())
const ym = (year: string | number, monthIdx: number) => `${year}-${String(monthIdx + 1).padStart(2, '0')}`

/** Turns "$1,234", "($1,234)" or "-$1,234" into a number. */
export function parseMoney(s: string): number | undefined {
  const t = s.replace(/\s/g, '')
  const m = t.match(/^(\()?(-)?\$(-)?([\d,]+(?:\.\d+)?)(\))?$/)
  if (!m) return undefined
  const n = Number(m[4].replace(/,/g, ''))
  if (!Number.isFinite(n)) return undefined
  return (m[1] && m[5]) || m[2] || m[3] ? -n : n
}

/**
 * Joins items that touch on the same baseline into words ("$" + "204,873" → "$204,873"), so a
 * label split into pieces by the PDF still reads as one.
 */
export function mergeItems(items: TextItem[], gap = 1.5, tolerance = 2): TextItem[] {
  const sorted = items
    .filter((i) => i.str.trim() !== '')
    .slice()
    .sort((a, b) => a.y - b.y || a.x - b.x)
  const out: TextItem[] = []
  for (const item of sorted) {
    const last = out[out.length - 1]
    if (last && Math.abs(last.y - item.y) <= tolerance && item.x - (last.x + last.width) <= gap && item.x >= last.x) {
      last.str += item.str
      last.width = item.x + item.width - last.x
    } else {
      out.push({ ...item })
    }
  }
  return out
}

/** Groups items into lines of text, top to bottom, each read left to right. */
export function toLines(items: TextItem[], tolerance = 3): string[] {
  const sorted = items.filter((i) => i.str.trim() !== '').slice().sort((a, b) => a.y - b.y)
  const rows: TextItem[][] = []
  for (const item of sorted) {
    const row = rows[rows.length - 1]
    if (row && Math.abs(row[0].y - item.y) <= tolerance) row.push(item)
    else rows.push([item])
  }
  return rows.map((row) =>
    row
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str.trim())
      .join(' ')
      .replace(/\s+/g, ' '),
  )
}

const pageText = (items: TextItem[]) => items.map((i) => i.str).join(' ')

/** Reads loan amount, maturities and DSCR from the PROPERTY SUMMARY table. */
export function parseSummary(lines: string[]): Omit<ParsedReport, 'noi' | 'noiByMonth'> {
  const problems: string[] = []
  const text = lines.join('\n')
  const result: Omit<ParsedReport, 'noi' | 'noiByMonth'> = { problems }

  const dscr = text.match(/T12\s+Debt\s+Service\s+Coverage\s+Ratio:?\s*([\d.]+)\s*x/i)
  if (dscr) result.dscr = Number(dscr[1])

  const loan = text.match(/Current\s+Loan\s+Amount:?\s*(\$[\d,]+)/i)
  if (loan) result.loan = parseMoney(loan[1])
  else problems.push('loan amount')

  // Maturities sit between the loan amount row and the interest rate row.
  const start = lines.findIndex((l) => /Current\s+Loan\s+Amount/i.test(l))
  const end = lines.findIndex((l, i) => i > start && /Interest\s+Rate|Debt\s+Service\s+Coverage/i.test(l))
  if (start < 0) {
    problems.push('loan maturity')
    return result
  }
  const block = lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join('\n')
    .replace(/(Current|Extended)\s+Loan\s+Maturity:?/gi, '\n')
  const re = new RegExp(`(?:([A-Za-z][A-Za-z .'&-]*?):\\s*)?${MONTH_WORD}\\s+(\\d{4})`, 'g')
  const found: { name?: string; month: string }[] = []
  for (const m of block.matchAll(re)) {
    found.push({ name: m[1]?.trim().toLowerCase(), month: ym(m[3], monthIndex(m[2])) })
  }
  if (found.length === 0) {
    problems.push('loan maturity')
    return result
  }
  // With property names (a portfolio), the extended list starts where a name repeats.
  let split = found.length > 1 ? 1 : found.length
  if (found[0].name) {
    const seen = new Set<string>()
    split = found.length
    for (let i = 0; i < found.length; i++) {
      const name = found[i].name ?? ''
      if (seen.has(name)) {
        split = i
        break
      }
      seen.add(name)
    }
  }
  const current = found.slice(0, split).map((f) => f.month)
  const extended = found.slice(split, split * 2).map((f) => f.month)
  result.maturity = current.slice().sort()[0]
  const latestExtended = extended.slice().sort().pop()
  if (latestExtended && latestExtended > (result.maturity ?? '')) result.fullyExtended = latestExtended
  return result
}

/**
 * Reads the 12 monthly NOI data labels from the T12 PROPERTY PERFORMANCE chart. Each "$…" label is
 * matched to the nearest month tick; the y-axis labels sit left of the first tick and are skipped.
 */
export function parseNoi(items: TextItem[], month?: string): { noi?: number; noiByMonth?: number[]; problem?: string } {
  const words = mergeItems(items)
  const ticks = words
    .filter((w) => /^[A-Z][a-z]{2}-\d{2}$/.test(w.str.trim()))
    .map((w) => ({ label: w.str.trim(), center: w.x + w.width / 2 }))
    .sort((a, b) => a.center - b.center)
  if (ticks.length !== 12) return { problem: `NOI chart (found ${ticks.length} months, expected 12)` }
  if (month) {
    const last = ticks[11].label
    const lastYm = ym(2000 + Number(last.slice(4)), monthIndex(last))
    if (lastYm !== month) return { problem: `NOI chart ends in ${last}, not the report month` }
  }
  const spacing = (ticks[11].center - ticks[0].center) / 11
  const values: (number | undefined)[] = Array(12).fill(undefined)
  for (const w of words) {
    const amount = parseMoney(w.str)
    if (amount === undefined) continue
    const center = w.x + w.width / 2
    let best = -1
    let bestDist = Infinity
    ticks.forEach((t, i) => {
      const d = Math.abs(t.center - center)
      if (d < bestDist) {
        best = i
        bestDist = d
      }
    })
    if (bestDist > spacing / 2) continue // an axis label
    if (values[best] !== undefined) return { problem: `NOI chart (two labels for ${ticks[best].label})` }
    values[best] = amount
  }
  const missing = ticks.filter((_, i) => values[i] === undefined).map((t) => t.label)
  if (missing.length > 0) return { problem: `NOI chart (no figure for ${missing.join(', ')})` }
  const noiByMonth = values as number[]
  return { noiByMonth, noi: noiByMonth.reduce((a, b) => a + b, 0) }
}

/** Drops the occupancy chart to the right of the PROPERTY SUMMARY table, so its text can't mix into table rows. */
function tableOnly(items: TextItem[]): TextItem[] {
  const chartTitle = items.find((i) => /^\s*PHYSICAL\b/i.test(i.str))
  return chartTitle ? items.filter((i) => i.x < chartTitle.x - 1) : items
}

/** Reads a whole report, finding the pages by their titles. `month` is the report month, YYYY-MM. */
export function parseReport(pages: TextItem[][], month?: string): ParsedReport {
  if (pages.every((p) => p.every((i) => i.str.trim() === ''))) {
    return { problems: ['the PDF has no readable text (it may be scanned images)'] }
  }
  const summaryPage = pages.find((p) => /Current\s+Loan\s+Amount/i.test(pageText(p)))
  const noiPage = pages.find((p) => /T12\s+PROPERTY\s+PERFORMANCE/i.test(pageText(p)))
  const execPage = pages.find((p) => /EXECUTIVE\s+SUMMARY/i.test(pageText(p)) && /DSCR/i.test(pageText(p)))

  const result: ParsedReport = summaryPage
    ? parseSummary(toLines(tableOnly(summaryPage)))
    : { problems: ['property summary page'] }

  if (result.dscr === undefined && execPage) {
    const m = toLines(execPage).join('\n').match(/DSCR:?\s*([\d.]+)\s*x/i)
    if (m) result.dscr = Number(m[1])
  }
  if (result.dscr === undefined) result.problems.push('DSCR')

  if (noiPage) {
    const noi = parseNoi(noiPage, month)
    if (noi.problem) result.problems.push(noi.problem)
    else {
      result.noi = noi.noi
      result.noiByMonth = noi.noiByMonth
    }
  } else {
    result.problems.push('NOI chart page')
  }
  return result
}

/** "Rise at The Meadows" and "Rise at the Meadows" are the same; so are "Rise on Country Club" and "rise on country club". */
export const normalizeName = (name: string) =>
  name
    .toLowerCase()
    .replace(/\bthe\b/g, '')
    .replace(/[^a-z0-9]/g, '')
