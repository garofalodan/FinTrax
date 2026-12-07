import { describe, expect, it } from 'vitest'
import { combineAmounts, monthsOfYear, totalsFor } from './cashflow'
import { parseMoney } from './format'
import { emptyData, reducer } from './realEstateStore'

describe('totalsFor', () => {
  it('computes NOI and net cash flow', () => {
    const t = totalsFor({
      rent: 2000,
      otherIncome: 50,
      management: 200,
      repairs: 150,
      propertyTax: 300,
      mortgagePrincipal: 400,
      mortgageInterest: 600,
    })
    expect(t.income).toBe(2050)
    expect(t.operatingExpenses).toBe(650)
    expect(t.noi).toBe(1400)
    expect(t.debtService).toBe(1000)
    expect(t.netCashFlow).toBe(400)
    expect(t.principalPaid).toBe(400)
  })

  it('treats an empty month as zero', () => {
    expect(totalsFor({}).netCashFlow).toBe(0)
  })
})

describe('combineAmounts', () => {
  it('adds months together', () => {
    const base = { propertyId: 'p', source: 'manual' as const, updatedAt: '' }
    const out = combineAmounts([
      { ...base, id: '1', month: '2026-01', amounts: { rent: 1000, repairs: 100 } },
      { ...base, id: '2', month: '2026-02', amounts: { rent: 1000 } },
    ])
    expect(out).toEqual({ rent: 2000, repairs: 100 })
  })
})

describe('monthsOfYear', () => {
  it('lists 12 months', () => {
    expect(monthsOfYear(2026)).toHaveLength(12)
    expect(monthsOfYear(2026)[0]).toBe('2026-01')
    expect(monthsOfYear(2026)[11]).toBe('2026-12')
  })
})

describe('parseMoney', () => {
  it('handles common formats', () => {
    expect(parseMoney('$1,234.50')).toBe(1234.5)
    expect(parseMoney('(250)')).toBe(-250)
    expect(parseMoney('-75.126')).toBe(-75.13)
    expect(parseMoney('')).toBeUndefined()
    expect(parseMoney('abc')).toBeNull()
  })
})

describe('reducer', () => {
  it('sets, imports and clears monthly amounts', () => {
    let data = reducer(emptyData(), {
      type: 'addProperty',
      property: { name: 'Elm', address: '', type: 'single-family', units: 1 },
    })
    const id = data.properties[0].id
    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: 90 })
    data = reducer(data, {
      type: 'importMonth',
      propertyId: id,
      month: '2026-03',
      amounts: { rent: 1800, management: 144 },
      source: 'pm-report',
      sourceRef: 'March owner statement.pdf',
    })
    expect(data.cashFlows).toHaveLength(1)
    expect(data.cashFlows[0].amounts).toEqual({ repairs: 90, rent: 1800, management: 144 })
    expect(data.cashFlows[0].source).toBe('pm-report')

    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: undefined })
    expect(data.cashFlows[0].amounts.repairs).toBeUndefined()

    data = reducer(data, { type: 'deleteProperty', id })
    expect(data).toEqual(emptyData())
  })
})
