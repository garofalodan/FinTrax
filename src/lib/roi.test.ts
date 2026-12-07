import { describe, expect, it } from 'vitest'
import type { RealEstateData } from '../types/realEstate'
import { emptyData, reducer, withSamples } from './realEstateStore'
import { roiFor } from './roi'

function setup() {
  let data: RealEstateData = { ...emptyData(), samplesSeeded: true }
  data = reducer(data, {
    type: 'addProperty',
    property: { name: 'Elm', address: '', type: 'single-family', units: 1, purchasePrice: 200000, cashInvested: 50000 },
  })
  const id = data.properties[0].id
  for (let m = 1; m <= 12; m++) {
    const month = `2026-${String(m).padStart(2, '0')}`
    data = reducer(data, {
      type: 'importMonth',
      propertyId: id,
      month,
      amounts: { rent: 2000, management: 200, mortgagePrincipal: 300, mortgageInterest: 700 },
      source: 'manual',
    })
  }
  data = reducer(data, { type: 'setBalance', propertyId: id, date: '2026-12-31', field: 'marketValue', value: 210000 })
  data = reducer(data, { type: 'setBalance', propertyId: id, date: '2026-12-31', field: 'loanBalance', value: 146400 })
  return { data, property: data.properties[0] }
}

describe('roiFor', () => {
  it('computes cash-on-cash, appreciation and total ROI for one year', () => {
    const { data, property } = setup()
    const r = roiFor(data, [property], [2026])
    expect(r.noi).toBe(21600) // (2000 - 200) * 12
    expect(r.netCashFlow).toBe(9600) // NOI - 12,000 mortgage
    expect(r.cashOnCash).toBeCloseTo(0.192)
    expect(r.principalPaid).toBe(3600)
    expect(r.appreciation).toBe(10000) // vs purchase price, no 2025 value
    expect(r.totalReturn).toBe(23200)
    expect(r.totalRoi).toBeCloseTo(0.464)
    expect(r.equity).toBe(63600)
    expect(r.capRate).toBeCloseTo(21600 / 210000)
  })

  it('averages yearly ratios over several years and uses the prior year-end value', () => {
    let { data, property } = setup()
    data = reducer(data, { type: 'setBalance', propertyId: property.id, date: '2024-12-31', field: 'marketValue', value: 190000 })
    const r = roiFor(data, [property], [2025, 2026])
    expect(r.appreciation).toBe(20000)
    expect(r.cashOnCash).toBeCloseTo(9600 / 2 / 50000)
  })

  it('leaves values blank when inputs are missing', () => {
    let { data, property } = setup()
    data = reducer(data, { type: 'updateProperty', id: property.id, changes: { cashInvested: undefined, purchasePrice: undefined } })
    const r = roiFor(data, [data.properties[0]], [2025])
    expect(r.cashOnCash).toBeUndefined()
    expect(r.appreciation).toBeUndefined()
    expect(r.equity).toBeUndefined()
  })
})

describe('sample properties', () => {
  it('adds 7 once, and remove clears them', () => {
    let data = withSamples(emptyData())
    expect(data.properties).toHaveLength(7)
    expect(withSamples(data).properties).toHaveLength(7)
    data = reducer(data, { type: 'removeSamples' })
    expect(data.properties).toHaveLength(0)
    expect(withSamples(data).properties).toHaveLength(0)
  })
})
