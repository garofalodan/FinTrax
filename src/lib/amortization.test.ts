import { describe, expect, it } from 'vitest'
import type { Loan } from '../types/realEstate'
import { addMonths, balanceOn, monthlyPayment, schedule, yearlySummary } from './amortization'
import { emptyData, mergeLoans, parseFile, reducer } from './realEstateStore'

// A made-up 30-year loan; expected values computed independently in a spreadsheet.
const loan: Loan = {
  id: 'l1',
  propertyId: 'p1',
  name: 'First mortgage',
  originalPrincipal: 300000,
  annualRate: 0.045,
  termMonths: 360,
  firstPaymentDate: '2021-03-01',
  monthlyEscrow: 500,
  createdAt: '',
}

describe('amortization', () => {
  it('computes the standard payment', () => {
    expect(monthlyPayment(300000, 0.045, 360)).toBeCloseTo(1520.06, 2)
    expect(monthlyPayment(12000, 0, 12)).toBe(1000)
  })

  it('splits payments into interest and principal and pays off exactly', () => {
    const rows = schedule(loan)
    expect(rows).toHaveLength(360)
    expect(rows[0].interest).toBeCloseTo(1125, 6)
    expect(rows[0].principal).toBeCloseTo(395.06, 2)
    expect(rows[0].totalPayment).toBeCloseTo(2020.06, 2)
    expect(rows[1].date).toBe('2021-04-01')
    expect(rows[359].date).toBe('2051-02-01')
    expect(rows[359].endingBalance).toBe(0)
    const totalPrincipal = rows.reduce((s, r) => s + r.principal, 0)
    expect(totalPrincipal).toBeCloseTo(300000, 6)
  })

  it('computes payoff return from the remaining balance', () => {
    const rows = schedule(loan)
    expect(rows[0].payoffReturn).toBeCloseTo((rows[0].payment * 12) / rows[0].endingBalance, 10)
    expect(rows[359].payoffReturn).toBeUndefined()
    const years = yearlySummary(rows)
    expect(years[0].payoffReturn).toBe(rows[9].payoffReturn)
  })

  it('finds the balance on a date and totals by year', () => {
    const rows = schedule(loan)
    expect(balanceOn(rows, '2021-02-15')).toBe(300000)
    expect(balanceOn(rows, '2021-03-01')).toBeCloseTo(rows[0].endingBalance, 6)
    const years = yearlySummary(rows)
    expect(years[0]).toMatchObject({ year: 2021, payments: 10 })
    expect(years[years.length - 1]).toMatchObject({ year: 2051, payments: 2, endingBalance: 0 })
  })

  it('adds months across year ends and short months', () => {
    expect(addMonths('2020-11-01', 2)).toBe('2021-01-01')
    expect(addMonths('2021-01-31', 1)).toBe('2021-02-28')
  })
})

describe('loans in the store', () => {
  it('adds a property with its loan, and deleting the property removes the loan', () => {
    let data = reducer(emptyData(), {
      type: 'addPropertyWithLoan',
      property: { name: 'Oak', address: '', type: 'condo', units: 1 },
      loan: {
        name: loan.name,
        originalPrincipal: loan.originalPrincipal,
        annualRate: loan.annualRate,
        termMonths: loan.termMonths,
        firstPaymentDate: loan.firstPaymentDate,
        monthlyEscrow: loan.monthlyEscrow,
      },
    })
    expect(data.loans[0].propertyId).toBe(data.properties[0].id)
    data = reducer(data, { type: 'deleteProperty', id: data.properties[0].id })
    expect(data.loans).toHaveLength(0)
  })

  it('merges a loans file by property id or name without touching the ledger', () => {
    let data = reducer(emptyData(), {
      type: 'addProperty',
      property: { name: 'Elm St', address: '', type: 'single-family', units: 1 },
    })
    data = reducer(data, {
      type: 'addEntry',
      entry: { propertyId: data.properties[0].id, date: '2026-01-01', category: 'rent', amount: 1, description: 'x', source: 'manual' },
    })
    const file = {
      properties: [
        { id: 'other-id', name: 'elm st', address: '', type: 'single-family', units: 1, createdAt: '' },
        { id: 'new-id', name: 'New One', address: '', type: 'condo', units: 1, createdAt: '' },
      ],
      loans: [loan, { ...loan, id: 'l2', propertyId: 'new-id' }].map((l, i) => (i === 0 ? { ...l, propertyId: 'other-id' } : l)),
    }
    const parsed = parseFile(file)
    expect(parsed?.kind).toBe('loans')
    if (parsed?.kind !== 'loans') return
    data = mergeLoans(data, parsed.properties, parsed.loans)
    expect(data.properties).toHaveLength(2)
    expect(data.loans.find((l) => l.id === 'l1')?.propertyId).toBe(data.properties[0].id)
    expect(data.ledger).toHaveLength(1)
    // Importing again does not duplicate.
    data = mergeLoans(data, parsed.properties, parsed.loans)
    expect(data.loans).toHaveLength(2)
    expect(data.properties).toHaveLength(2)
  })
})
