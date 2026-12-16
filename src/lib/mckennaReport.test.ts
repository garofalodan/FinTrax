import { describe, expect, it } from 'vitest'
import { mergeItems, normalizeName, parseMoney, parseNoi, parseReport, parseSummary, toLines, type TextItem } from './mckennaReport'

/** A text item about 6pt wide per character, like the PDF's 10pt Arial. */
const t = (str: string, x: number, y: number): TextItem => ({ str, x, y, width: str.length * 6 })

// Rise on Country Club, October 2026, page 6 (laid out as in the PDF).
const countryClubSummary: TextItem[] = [
  t('PROPERTY SUMMARY', 45, 126),
  t('Units:', 50, 186), t('272', 450, 186),
  t('PHYSICAL OCCUPANCY', 682, 184),
  t('92.3%', 525, 225), t('91.5%', 563, 227),
  t('Acquisition Date:', 50, 236), t('March 2022', 400, 236),
  t('Current Cash', 50, 286), t('1', 122, 283), t(':', 128, 286), t('$219,019', 410, 286),
  t('Current Loan Amount:', 50, 311), t('$46,355,742', 397, 311),
  t('Current Loan Maturity:', 50, 336), t('April 2027', 410, 336),
  t('Extended Loan Maturity:', 50, 361), t('April 2028', 410, 361),
  t('Current Interest Rate (All-in):', 50, 386), t('7.17%', 430, 386),
  t('Cap Expiration:', 98, 461), t('Uncapped', 410, 461),
  t('Nov-25', 522, 438), t('Oct-26', 930, 438),
  t('T12 Debt Service Coverage Ratio:', 50, 486), t('0.62x', 438, 486),
]

// The Phoenix Portfolio, October 2026, page 6: one maturity per property, labels centered on the group.
const phoenixSummary: TextItem[] = [
  t('Current Loan Amount:', 50, 285), t('$71,109,573', 397, 285),
  t('Canyon West:', 326, 304), t('Apr 2027', 412, 304),
  t('Current Loan Maturity:', 50, 321), t('North Mountain:', 308, 320), t('May 2027', 412, 320),
  t('Palms:', 367, 336), t('May 2027', 412, 336),
  t('Canyon West:', 326, 355), t('Apr 2027', 412, 355),
  t('Extended Loan Maturity:', 50, 371), t('North Mountain:', 308, 371), t('May 2028', 412, 371),
  t('Palms:', 367, 387), t('May 2028', 412, 387),
  t('Current Interest Rate (All-in)', 50, 406), t('2', 238, 403), t(':', 244, 406), t('5.07%', 430, 406),
  t('Canyon West:', 326, 481), t('Apr 2027', 412, 481),
  t('Cap Expiration:', 98, 497), t('North Mountain:', 308, 497), t('May 2028', 412, 497),
  t('T12 Debt Service Coverage Ratio:', 50, 533), t('0.59x', 438, 533),
]

const MONTHS = ['Nov-25', 'Dec-25', 'Jan-26', 'Feb-26', 'Mar-26', 'Apr-26', 'May-26', 'Jun-26', 'Jul-26', 'Aug-26', 'Sep-26', 'Oct-26']
const NOI = [204873, 182771, 182925, 198107, 169663, 166584, 175145, 174020, 188619, 155118, 166637, 150834]

// Rise on Country Club, October 2026, page 7: axis labels on the left, data labels above each month.
function noiPage(labels = NOI.map((n) => `$${n.toLocaleString('en-US')}`)): TextItem[] {
  const items: TextItem[] = [
    t('T12 PROPERTY PERFORMANCE', 45, 126),
    t('Total Income', 328, 179), t('NOI', 710, 179),
    t('$400,000', 49, 203), t('$300,000', 49, 314), t('$200,000', 49, 425), t('$100,000', 49, 536), t('$0', 80, 647),
  ]
  MONTHS.forEach((m, i) => {
    const center = 141 + i * 72.2
    items.push(t(m, center - 18, 661))
    if (labels[i]) items.push(t(labels[i], center - 24, 410 + (i % 3) * 20))
  })
  return items
}

describe('parseMoney', () => {
  it('reads dollars, including negatives', () => {
    expect(parseMoney('$204,873')).toBe(204873)
    expect(parseMoney('($12,345)')).toBe(-12345)
    expect(parseMoney('-$12,345')).toBe(-12345)
    expect(parseMoney('0.62x')).toBeUndefined()
  })
})

describe('toLines and mergeItems', () => {
  it('groups by line and joins split words', () => {
    expect(toLines([t('b', 50, 10), t('a', 10, 11), t('c', 10, 30)])).toEqual(['a b', 'c'])
    expect(mergeItems([t('$', 10, 5), { str: '204,873', x: 16, y: 5, width: 42 }]).map((i) => i.str)).toEqual(['$204,873'])
  })
})

describe('parseSummary', () => {
  it('reads a single-loan property', () => {
    const r = parseReport([countryClubSummary], '2026-10')
    expect(r.dscr).toBe(0.62)
    expect(r.loan).toBe(46355742)
    expect(r.maturity).toBe('2027-04')
    expect(r.fullyExtended).toBe('2028-04')
  })

  it('reads a portfolio: earliest current maturity, latest extended maturity, cap dates ignored', () => {
    const r = parseSummary(toLines(phoenixSummary))
    expect(r.loan).toBe(71109573)
    expect(r.maturity).toBe('2027-04')
    expect(r.fullyExtended).toBe('2028-05')
    expect(r.dscr).toBe(0.59)
    expect(r.problems).toEqual([])
  })

  it('leaves fully extended empty when there is no extension', () => {
    const lines = ['Current Loan Amount: $43,695,570', 'Current Loan Maturity: October 2027', 'Extended Loan Maturity: N/A', 'Current Interest Rate: 6.40%']
    const r = parseSummary(lines)
    expect(r.maturity).toBe('2027-10')
    expect(r.fullyExtended).toBeUndefined()
  })

  it('says what is missing', () => {
    expect(parseSummary(['Units: 272']).problems).toEqual(['loan amount', 'loan maturity'])
  })
})

describe('parseNoi', () => {
  it('adds up the 12 monthly NOI labels and skips the axis', () => {
    const r = parseNoi(noiPage(), '2026-10')
    expect(r.problem).toBeUndefined()
    expect(r.noiByMonth).toEqual(NOI)
    expect(r.noi).toBe(2115296) // matches the October figure typed in by hand
  })

  it('refuses a chart for a different month', () => {
    expect(parseNoi(noiPage(), '2026-11').problem).toMatch(/ends in Oct-26/)
  })

  it('reports a missing month instead of guessing', () => {
    const labels = NOI.map((n) => `$${n.toLocaleString('en-US')}`)
    labels[4] = ''
    expect(parseNoi(noiPage(labels)).problem).toMatch(/no figure for Mar-26/)
  })
})

describe('parseReport', () => {
  it('reads a whole report and falls back to the executive summary DSCR', () => {
    const exec: TextItem[] = [t('EXECUTIVE SUMMARY', 45, 126), t('DSCR: 0.62x', 780, 660)]
    const summary = countryClubSummary.filter((i) => !/Coverage|0\.62x/.test(i.str))
    const r = parseReport([[], exec, summary, noiPage()], '2026-10')
    expect(r).toMatchObject({ dscr: 0.62, loan: 46355742, noi: 2115296, maturity: '2027-04', problems: [] })
  })

  it('flags a PDF without text', () => {
    expect(parseReport([[], []]).problems[0]).toMatch(/no readable text/)
  })
})

describe('normalizeName', () => {
  it('ignores case, "the" and punctuation', () => {
    expect(normalizeName('Rise at The Meadows')).toBe(normalizeName('Rise at the Meadows'))
  })
})
