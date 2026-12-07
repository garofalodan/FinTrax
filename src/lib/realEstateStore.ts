import { createContext, useContext } from 'react'
import type {
  DataSource,
  ID,
  LineItem,
  MonthlyCashFlow,
  Property,
  RealEstateData,
} from '../types/realEstate'

/**
 * All Real Estate data lives in one object, changed only through the actions
 * below. Today it is saved in the browser (localStorage). Later the same
 * actions can be pointed at a database (e.g. Supabase) without touching the screens.
 */

export const STORAGE_KEY = 'fintrax.realEstate.v1'

export const emptyData = (): RealEstateData => ({ properties: [], cashFlows: [], balances: [] })

export type Action =
  | { type: 'addProperty'; property: Omit<Property, 'id' | 'createdAt'> }
  | { type: 'updateProperty'; id: ID; changes: Partial<Omit<Property, 'id' | 'createdAt'>> }
  | { type: 'deleteProperty'; id: ID }
  | {
      type: 'setAmount'
      propertyId: ID
      month: string
      item: LineItem
      value: number | undefined
    }
  | {
      /**
       * Bring in a whole month at once, e.g. parsed from a property manager's
       * report. Supplied line items overwrite what is there; others are kept.
       */
      type: 'importMonth'
      propertyId: ID
      month: string
      amounts: Partial<Record<LineItem, number>>
      source: DataSource
      sourceRef?: string
    }
  | {
      type: 'setBalance'
      propertyId: ID
      date: string
      field: 'marketValue' | 'loanBalance'
      value: number | undefined
    }
  | { type: 'removeSamples' }
  | { type: 'replaceAll'; data: RealEstateData }

const newId = () => crypto.randomUUID()
const now = () => new Date().toISOString()

function upsertMonth(
  data: RealEstateData,
  propertyId: ID,
  month: string,
  update: (existing: MonthlyCashFlow) => MonthlyCashFlow,
): RealEstateData {
  const index = data.cashFlows.findIndex((c) => c.propertyId === propertyId && c.month === month)
  const existing: MonthlyCashFlow =
    index >= 0
      ? data.cashFlows[index]
      : { id: newId(), propertyId, month, amounts: {}, source: 'manual', updatedAt: now() }
  const updated = { ...update(existing), updatedAt: now() }
  const cashFlows =
    index >= 0
      ? data.cashFlows.map((c, i) => (i === index ? updated : c))
      : [...data.cashFlows, updated]
  return { ...data, cashFlows }
}

export function reducer(data: RealEstateData, action: Action): RealEstateData {
  switch (action.type) {
    case 'addProperty':
      return {
        ...data,
        properties: [...data.properties, { ...action.property, id: newId(), createdAt: now() }],
      }
    case 'updateProperty':
      return {
        ...data,
        properties: data.properties.map((p) => (p.id === action.id ? { ...p, ...action.changes } : p)),
      }
    case 'deleteProperty':
      return {
        properties: data.properties.filter((p) => p.id !== action.id),
        cashFlows: data.cashFlows.filter((c) => c.propertyId !== action.id),
        balances: data.balances.filter((b) => b.propertyId !== action.id),
      }
    case 'setAmount':
      return upsertMonth(data, action.propertyId, action.month, (row) => {
        const amounts = { ...row.amounts }
        if (action.value === undefined) delete amounts[action.item]
        else amounts[action.item] = action.value
        return { ...row, amounts }
      })
    case 'importMonth':
      return upsertMonth(data, action.propertyId, action.month, (row) => ({
        ...row,
        amounts: { ...row.amounts, ...action.amounts },
        source: action.source,
        sourceRef: action.sourceRef,
      }))
    case 'setBalance': {
      const index = data.balances.findIndex((b) => b.propertyId === action.propertyId && b.date === action.date)
      const existing =
        index >= 0
          ? data.balances[index]
          : { id: newId(), propertyId: action.propertyId, date: action.date, marketValue: 0, loanBalance: 0 }
      const updated = { ...existing, [action.field]: action.value ?? 0 }
      const balances =
        index >= 0 ? data.balances.map((b, i) => (i === index ? updated : b)) : [...data.balances, updated]
      return { ...data, balances }
    }
    case 'removeSamples': {
      const sampleIds = new Set(data.properties.filter((p) => p.isSample).map((p) => p.id))
      return {
        ...data,
        properties: data.properties.filter((p) => !sampleIds.has(p.id)),
        cashFlows: data.cashFlows.filter((c) => !sampleIds.has(c.propertyId)),
        balances: data.balances.filter((b) => !sampleIds.has(b.propertyId)),
      }
    }
    case 'replaceAll':
      return action.data
  }
}

export const SAMPLE_PROPERTY_NAMES = [
  'Maple Street Duplex',
  'Lakeview Condo',
  'Oak Ridge Single Family',
  'Riverside Fourplex',
  'Pine Hill Townhouse',
  'Cedar Lane Rental',
  'Harbor Point Condo',
]

const SAMPLE_TYPES: Property['type'][] = [
  'multi-family',
  'condo',
  'single-family',
  'multi-family',
  'townhouse',
  'single-family',
  'condo',
]

/** Adds the placeholder properties the first time the app is opened (and never again once removed). */
export function withSamples(data: RealEstateData): RealEstateData {
  if (data.samplesSeeded) return data
  const samples: Property[] = SAMPLE_PROPERTY_NAMES.map((name, i) => ({
    id: newId(),
    name,
    address: '',
    type: SAMPLE_TYPES[i],
    units: name.includes('Duplex') ? 2 : name.includes('Fourplex') ? 4 : 1,
    isSample: true,
    createdAt: now(),
  }))
  return { ...data, properties: [...data.properties, ...samples], samplesSeeded: true }
}

export function loadData(): RealEstateData {
  let data = emptyData()
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) data = { ...emptyData(), ...(JSON.parse(raw) as Partial<RealEstateData>) }
  } catch {
    // Unreadable saved data: start fresh.
  }
  return withSamples(data)
}

export function saveData(data: RealEstateData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

/** Basic shape check for a backup file before restoring it. */
export function isRealEstateData(value: unknown): value is RealEstateData {
  const v = value as RealEstateData
  return (
    !!v &&
    Array.isArray(v.properties) &&
    Array.isArray(v.cashFlows) &&
    Array.isArray(v.balances ?? [])
  )
}

export const RealEstateContext = createContext<{
  data: RealEstateData
  dispatch: (action: Action) => void
} | null>(null)

export function useRealEstate() {
  const ctx = useContext(RealEstateContext)
  if (!ctx) throw new Error('useRealEstate must be used inside <RealEstateProvider>')
  return ctx
}
