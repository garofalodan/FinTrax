import { describe, expect, it } from 'vitest'
import { amountsFromEntries, monthsOfYear, totalsFor } from './cashflow'
import { parseMoney } from './format'
import { emptyData, migrate, parseBackup, reducer } from './realEstateStore'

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

describe('amountsFromEntries', () => {
  it('adds entries by category', () => {
    const base = { propertyId: 'p', source: 'manual' as const, description: '', createdAt: '' }
    const out = amountsFromEntries([
      { ...base, id: '1', date: '2026-01-03', category: 'rent', amount: 1000 },
      { ...base, id: '2', date: '2026-01-20', category: 'rent', amount: 1000.1 },
      { ...base, id: '3', date: '2026-01-20', category: 'repairs', amount: 100 },
    ])
    expect(out).toEqual({ rent: 2000.1, repairs: 100 })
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
  const setup = () => {
    const data = reducer(emptyData(), {
      type: 'addProperty',
      property: { name: 'Elm', address: '', type: 'single-family', units: 1 },
    })
    return { data, id: data.properties[0].id }
  }
  const monthTotal = (data: ReturnType<typeof emptyData>, item: string) =>
    data.ledger.filter((e) => e.category === item && e.date.startsWith('2026-03')).reduce((s, e) => s + e.amount, 0)

  it('sheet edits balance against other ledger entries', () => {
    let { data, id } = setup()
    data = reducer(data, {
      type: 'addEntry',
      entry: { propertyId: id, date: '2026-03-14', category: 'repairs', amount: 250, description: 'Plumber', source: 'manual' },
    })
    // Typing 400 in the March repairs cell adds a 150 sheet entry.
    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: 400 })
    expect(monthTotal(data, 'repairs')).toBe(400)
    expect(data.ledger.find((e) => e.source === 'sheet')?.amount).toBe(150)
    // Changing it again adjusts the same sheet entry.
    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: 300 })
    expect(data.ledger.filter((e) => e.source === 'sheet')).toHaveLength(1)
    expect(monthTotal(data, 'repairs')).toBe(300)
    // Clearing removes the sheet entry but keeps the manual one.
    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: undefined })
    expect(data.ledger).toHaveLength(1)
    expect(data.ledger[0].description).toBe('Plumber')
  })

  it('imports replace earlier imports for the same month and categories only', () => {
    let { data, id } = setup()
    const imp = (rent: number) =>
      reducer(data, {
        type: 'importMonth',
        propertyId: id,
        month: '2026-03',
        amounts: { rent, management: 144 },
        source: 'pm-report',
        sourceRef: 'March report.pdf',
      })
    data = reducer(data, { type: 'setAmount', propertyId: id, month: '2026-03', item: 'repairs', value: 90 })
    data = imp(1800)
    data = imp(1850)
    expect(monthTotal(data, 'rent')).toBe(1850)
    expect(monthTotal(data, 'management')).toBe(144)
    expect(monthTotal(data, 'repairs')).toBe(90)
    expect(data.ledger).toHaveLength(3)
  })

  it('edits and deletes entries; deleting a property removes its entries', () => {
    let { data, id } = setup()
    data = reducer(data, {
      type: 'addEntry',
      entry: { propertyId: id, date: '2026-03-01', category: 'rent', amount: 1000, description: 'Rent', source: 'manual' },
    })
    const entryId = data.ledger[0].id
    data = reducer(data, { type: 'updateEntry', id: entryId, changes: { amount: 1100 } })
    expect(data.ledger[0].amount).toBe(1100)
    data = reducer(data, { type: 'deleteEntry', id: entryId })
    expect(data.ledger).toHaveLength(0)
    data = reducer(data, { type: 'deleteProperty', id })
    expect(data).toEqual(emptyData())
  })
})

describe('older backups', () => {
  it('turns monthly totals into ledger entries', () => {
    const old = {
      properties: [{ id: 'p1', name: 'Elm', address: '', type: 'single-family', units: 1, createdAt: '' }],
      cashFlows: [
        {
          id: 'c1',
          propertyId: 'p1',
          month: '2026-01',
          amounts: { rent: 9527.5, repairs: 1344 },
          source: 'pm-report',
          sourceRef: 'Feb report.pdf',
          updatedAt: '2026-12-07T00:00:00Z',
        },
      ],
      balances: [],
    }
    const data = parseBackup(old)!
    expect(data.ledger).toHaveLength(2)
    expect(data.ledger.every((e) => e.source === 'pm-report' && e.date === '2026-01-01')).toBe(true)
    expect(data.samplesSeeded).toBe(true)
    expect(parseBackup({ hello: 1 })).toBeNull()
    expect(migrate({ ...data }).ledger).toHaveLength(2)
  })
})
