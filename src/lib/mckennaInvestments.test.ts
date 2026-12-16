import { describe, expect, it } from 'vitest'
import type { InvestmentReport, RealEstateData } from '../types/realEstate'
import {
  MCKENNA_INVESTMENTS,
  debtYieldFor,
  debtYieldLevel,
  defaultRefreshMonth,
  dscrFor,
  dscrLevel,
  investedTotal,
  loanTermsFor,
  monthsUntil,
  nextMonth,
  originalTotal,
  parseDscr,
  reportMonths,
} from './mckennaInvestments'
import { emptyData, migrate, reducer } from './realEstateStore'

const meadows = MCKENNA_INVESTMENTS.find((i) => i.id === 'the-meadows')!

describe('McKenna investments', () => {
  it('computes debt yield as T12 NOI over loan amount', () => {
    // Rise at The Meadows, Aug 2026: T12 NOI $1,150,447 on a $14,756,777 loan.
    expect(debtYieldFor(meadows, '2026-08')).toBeCloseTo(7.8, 1)
    // Phoenix Portfolio has no September report.
    const phoenix = MCKENNA_INVESTMENTS.find((i) => i.id === 'phoenix-portfolio')!
    expect(debtYieldFor(phoenix, '2026-09')).toBeUndefined()
    expect(debtYieldLevel(5.0)).toBe('bad')
    expect(debtYieldLevel(7.6)).toBe('watch')
    expect(debtYieldLevel(9.2)).toBe('ok')
    // Boundaries: 6.5% and 9% themselves are not flagged as below.
    expect(debtYieldLevel(6.5)).toBe('watch')
    expect(debtYieldLevel(9)).toBe('ok')
    expect(dscrLevel(1.25)).toBe('ok')
    expect(dscrLevel(1.24)).toBe('watch')
  })

  it('totals invested amounts by share class', () => {
    expect(investedTotal(meadows)).toBe(100000)
    // REI MC sheet total ($1,150,460) less Palmera ($75,000) and ATM ($52,000), which are not McKenna/Rise48 deals.
    expect(MCKENNA_INVESTMENTS.reduce((sum, i) => sum + investedTotal(i), 0)).toBe(1023460)
    // Original equals final except Broadway and Encore, which each started at $50,000.
    expect(originalTotal(meadows)).toBe(100000)
    expect(originalTotal(MCKENNA_INVESTMENTS.find((i) => i.id === 'broadway')!)).toBe(50000)
    expect(MCKENNA_INVESTMENTS.reduce((sum, i) => sum + originalTotal(i), 0)).toBe(950000)
  })

  it('parses DSCR typed as 1.18, 1.18x or 118%', () => {
    expect(parseDscr('1.18')).toBe(1.18)
    expect(parseDscr(' 1.18x ')).toBe(1.18)
    expect(parseDscr('118%')).toBe(1.18)
    expect(parseDscr('')).toBeUndefined()
    expect(parseDscr('abc')).toBeNull()
  })

  it('grades DSCR against 1.00x and 1.25x', () => {
    expect(dscrLevel(0.83)).toBe('bad')
    expect(dscrLevel(1.17)).toBe('watch')
    expect(dscrLevel(1.46)).toBe('ok')
  })

  it('counts months to maturity', () => {
    expect(monthsUntil('2027-09', '2026-12-15')).toBe(9)
    expect(monthsUntil('2026-11', '2026-12-15')).toBe(-1)
  })

  it('uses the reported DSCR until a value is typed, and reverts when cleared', () => {
    let data: RealEstateData = emptyData()
    expect(dscrFor(meadows, '2026-10', data.investmentDscr)).toEqual({ value: 1.46, edited: false })
    data = reducer(data, { type: 'setInvestmentDscr', investmentId: 'the-meadows', month: '2026-10', value: 1.5 })
    expect(dscrFor(meadows, '2026-10', data.investmentDscr)).toEqual({ value: 1.5, edited: true })
    data = reducer(data, { type: 'setInvestmentDscr', investmentId: 'the-meadows', month: '2026-10', value: 1.52 })
    expect(data.investmentDscr).toHaveLength(1)
    data = reducer(data, { type: 'setInvestmentDscr', investmentId: 'the-meadows', month: '2026-10', value: undefined })
    expect(dscrFor(meadows, '2026-10', data.investmentDscr)).toEqual({ value: 1.46, edited: false })
  })

  it('keeps typed DSCR values through a backup restore', () => {
    const saved = { ...emptyData(), investmentDscr: [{ investmentId: 'encore', month: '2026-11', dscr: 0.9 }] }
    expect(migrate(JSON.parse(JSON.stringify(saved))).investmentDscr).toEqual(saved.investmentDscr)
  })
})

describe('fetched reports', () => {
  const r = (investmentId: string, month: string, extra: Partial<InvestmentReport> = {}): InvestmentReport => ({
    investmentId,
    month,
    fetchedAt: '2027-01-05T00:00:00Z',
    ...extra,
  })

  it('refreshes the month after the newest data, or finishes a partly fetched month', () => {
    expect(defaultRefreshMonth([])).toBe('2026-11')
    expect(defaultRefreshMonth([r('parkside', '2026-11')])).toBe('2026-11')
    expect(defaultRefreshMonth(MCKENNA_INVESTMENTS.map((i) => r(i.id, '2026-11')))).toBe('2026-12')
    expect(nextMonth('2026-12')).toBe('2027-01')
  })

  it('uses fetched DSCR, debt yield inputs and maturities', () => {
    const parkside = MCKENNA_INVESTMENTS.find((i) => i.id === 'parkside')!
    const reports = [r('parkside', '2026-11', { dscr: 1.01, noi: 2700000, loan: 45000000, maturity: '2028-10', fullyExtended: '2029-10' })]
    expect(reportMonths(reports)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11'])
    expect(dscrFor(parkside, '2026-11', [], reports)).toEqual({ value: 1.01, edited: false })
    expect(dscrFor(parkside, '2026-11', [{ investmentId: 'parkside', month: '2026-11', dscr: 1.2 }], reports).value).toBe(1.2)
    expect(debtYieldFor(parkside, '2026-11', reports)).toBeCloseTo(6)
    expect(debtYieldFor(parkside, '2026-10', reports)).toBeCloseTo((2697607 / 43695570) * 100)
    expect(loanTermsFor(parkside, reports)).toEqual({ maturity: '2028-10', fullyExtended: '2029-10', fromReport: '2026-11' })
    expect(loanTermsFor(parkside, [])).toEqual({ maturity: '2027-10', fullyExtended: undefined })
  })
})

describe('saveInvestmentReports', () => {
  it('replaces an earlier fetch for the same investment and month, and survives a backup round trip', () => {
    const a = { investmentId: 'parkside', month: '2026-11', dscr: 1, fetchedAt: 'x' }
    let data = reducer(emptyData(), { type: 'saveInvestmentReports', reports: [a] })
    data = reducer(data, { type: 'saveInvestmentReports', reports: [{ ...a, dscr: 1.1 }] })
    expect(data.investmentReports).toEqual([{ ...a, dscr: 1.1 }])
    expect(migrate(JSON.parse(JSON.stringify(data))).investmentReports).toEqual(data.investmentReports)
  })
})
