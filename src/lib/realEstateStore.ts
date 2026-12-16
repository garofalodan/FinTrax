import { createContext, useContext } from 'react'
import type {
  BalanceSnapshot,
  InvestmentDscr,
  InvestmentReport,
  DataSource,
  ID,
  LedgerEntry,
  LineItem,
  Loan,
  MonthlyCashFlow,
  Property,
  RealEstateData,
} from '../types/realEstate'

/**
 * All Real Estate data lives in one object, changed only through the actions
 * below. Today it is saved in the browser (localStorage). Later the same
 * actions can be pointed at a database (e.g. Supabase) without touching the screens.
 *
 * The ledger is the source of truth. Typing a number into a Cash Flow sheet cell
 * adds (or adjusts) one "sheet" ledger entry so that the month's total matches
 * what was typed; every other entry for that month is left alone.
 */

export const STORAGE_KEY = 'fintrax.realEstate.v1'

export const emptyData = (): RealEstateData => ({ properties: [], ledger: [], balances: [], loans: [] })

export type EntryInput = Omit<LedgerEntry, 'id' | 'createdAt'>
export type LoanInput = Omit<Loan, 'id' | 'createdAt'>

export type Action =
  | { type: 'addProperty'; property: Omit<Property, 'id' | 'createdAt'> }
  | { type: 'updateProperty'; id: ID; changes: Partial<Omit<Property, 'id' | 'createdAt'>> }
  | { type: 'deleteProperty'; id: ID }
  | { type: 'addEntry'; entry: EntryInput }
  | { type: 'updateEntry'; id: ID; changes: Partial<EntryInput> }
  | { type: 'deleteEntry'; id: ID }
  | {
      /** A Cash Flow sheet cell was edited: make the month/category total equal `value`. */
      type: 'setAmount'
      propertyId: ID
      month: string
      item: LineItem
      value: number | undefined
    }
  | {
      /**
       * Bring in a whole month at once, e.g. from a property manager's report.
       * Earlier imported entries for the same property, month and categories are replaced.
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
  | { type: 'addLoan'; loan: LoanInput }
  | { type: 'updateLoan'; id: ID; changes: Partial<LoanInput> }
  | { type: 'deleteLoan'; id: ID }
  | {
      /** Adds a property and its first loan in one step. */
      type: 'addPropertyWithLoan'
      /** Optional id for the new property, so the screen can select it right away. */
      propertyId?: ID
      property: Omit<Property, 'id' | 'createdAt'>
      loan: Omit<LoanInput, 'propertyId'>
    }
  | {
      /** Merge loans (and any properties they need) from a loans file, leaving everything else alone. */
      type: 'mergeLoans'
      properties: Property[]
      loans: Loan[]
    }
  | {
      /** A DSCR cell on the McKenna Capital tab was edited. `undefined` clears it. */
      type: 'setInvestmentDscr'
      investmentId: string
      month: string
      value: number | undefined
    }
  | {
      /** Report figures fetched from Gmail. Replaces any earlier fetch for the same investment and month. */
      type: 'saveInvestmentReports'
      reports: InvestmentReport[]
    }
  | { type: 'removeSamples' }
  | { type: 'replaceAll'; data: RealEstateData }

const newId = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const round2 = (n: number) => Math.round(n * 100) / 100

const inMonth = (e: LedgerEntry, propertyId: ID, month: string, item: LineItem) =>
  e.propertyId === propertyId && e.category === item && e.date.startsWith(`${month}-`)

const sheetDescription = 'Entered on Cash Flow sheet'
const importDescription = 'PM report monthly total'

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
        ...data,
        properties: data.properties.filter((p) => p.id !== action.id),
        ledger: data.ledger.filter((e) => e.propertyId !== action.id),
        balances: data.balances.filter((b) => b.propertyId !== action.id),
        loans: data.loans.filter((l) => l.propertyId !== action.id),
      }
    case 'addEntry':
      return { ...data, ledger: [...data.ledger, { ...action.entry, id: newId(), createdAt: now() }] }
    case 'updateEntry':
      return {
        ...data,
        ledger: data.ledger.map((e) => (e.id === action.id ? { ...e, ...action.changes } : e)),
      }
    case 'deleteEntry':
      return { ...data, ledger: data.ledger.filter((e) => e.id !== action.id) }
    case 'setAmount': {
      const { propertyId, month, item, value } = action
      const matching = data.ledger.filter((e) => inMonth(e, propertyId, month, item))
      const others = matching.filter((e) => e.source !== 'sheet').reduce((sum, e) => sum + e.amount, 0)
      const ledger = data.ledger.filter((e) => !(inMonth(e, propertyId, month, item) && e.source === 'sheet'))
      const needed = value === undefined ? 0 : round2(value - others)
      if (needed !== 0) {
        const previous = matching.find((e) => e.source === 'sheet')
        ledger.push({
          id: previous?.id ?? newId(),
          propertyId,
          date: `${month}-01`,
          category: item,
          amount: needed,
          description: previous?.description ?? sheetDescription,
          source: 'sheet',
          createdAt: previous?.createdAt ?? now(),
        })
      }
      return { ...data, ledger }
    }
    case 'importMonth': {
      const { propertyId, month, amounts, source, sourceRef } = action
      const items = Object.keys(amounts) as LineItem[]
      const ledger = data.ledger.filter(
        (e) => !(e.source === source && items.some((item) => inMonth(e, propertyId, month, item))),
      )
      for (const item of items) {
        const amount = amounts[item]
        if (!amount) continue
        ledger.push({
          id: newId(),
          propertyId,
          date: `${month}-01`,
          category: item,
          amount,
          description: source === 'pm-report' ? importDescription : sheetDescription,
          source,
          sourceRef,
          createdAt: now(),
        })
      }
      return { ...data, ledger }
    }
    case 'setBalance': {
      const index = data.balances.findIndex((b) => b.propertyId === action.propertyId && b.date === action.date)
      const existing: BalanceSnapshot =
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
        ledger: data.ledger.filter((e) => !sampleIds.has(e.propertyId)),
        balances: data.balances.filter((b) => !sampleIds.has(b.propertyId)),
        loans: data.loans.filter((l) => !sampleIds.has(l.propertyId)),
      }
    }
    case 'addLoan':
      return { ...data, loans: [...data.loans, { ...action.loan, id: newId(), createdAt: now() }] }
    case 'updateLoan':
      return { ...data, loans: data.loans.map((l) => (l.id === action.id ? { ...l, ...action.changes } : l)) }
    case 'deleteLoan':
      return { ...data, loans: data.loans.filter((l) => l.id !== action.id) }
    case 'addPropertyWithLoan': {
      const propertyId = action.propertyId ?? newId()
      return {
        ...data,
        properties: [...data.properties, { ...action.property, id: propertyId, createdAt: now() }],
        loans: [...data.loans, { ...action.loan, propertyId, id: newId(), createdAt: now() }],
      }
    }
    case 'mergeLoans':
      return mergeLoans(data, action.properties, action.loans)
    case 'setInvestmentDscr': {
      const { investmentId, month, value } = action
      const rest = (data.investmentDscr ?? []).filter((d) => !(d.investmentId === investmentId && d.month === month))
      const next: InvestmentDscr[] = value === undefined ? rest : [...rest, { investmentId, month, dscr: value }]
      return { ...data, investmentDscr: next }
    }
    case 'saveInvestmentReports': {
      const key = (r: InvestmentReport) => `${r.investmentId}|${r.month}`
      const incoming = new Set(action.reports.map(key))
      const kept = (data.investmentReports ?? []).filter((r) => !incoming.has(key(r)))
      return { ...data, investmentReports: [...kept, ...action.reports] }
    }
    case 'replaceAll':
      return action.data
  }
}

/**
 * Adds loans from a loans file. A loan's property is matched by id, then by
 * name; if neither matches, the property from the file is added. Loans
 * already present (same id) are replaced, so importing twice is harmless.
 */
export function mergeLoans(data: RealEstateData, fileProperties: Property[], fileLoans: Loan[]): RealEstateData {
  const properties = [...data.properties]
  const idMap = new Map<ID, ID>()
  for (const fp of fileProperties) {
    const match =
      properties.find((p) => p.id === fp.id) ??
      properties.find((p) => p.name.trim().toLowerCase() === fp.name.trim().toLowerCase())
    if (match) idMap.set(fp.id, match.id)
    else {
      properties.push(fp)
      idMap.set(fp.id, fp.id)
    }
  }
  const incoming = fileLoans.map((l) => ({ ...l, propertyId: idMap.get(l.propertyId) ?? l.propertyId }))
  const ids = new Set(incoming.map((l) => l.id))
  return { ...data, properties, loans: [...data.loans.filter((l) => !ids.has(l.id)), ...incoming] }
}

/** Data as saved by older versions may have monthly totals (`cashFlows`) instead of a ledger. */
type StoredData = Partial<RealEstateData> & { cashFlows?: MonthlyCashFlow[] }

/** Turns monthly totals from older versions or older backups into ledger entries. */
export function migrate(stored: StoredData): RealEstateData {
  const { cashFlows, ...rest } = stored
  const ledger = [...(rest.ledger ?? [])]
  for (const row of cashFlows ?? []) {
    for (const [item, amount] of Object.entries(row.amounts) as [LineItem, number][]) {
      if (!amount) continue
      const imported = row.source === 'pm-report'
      ledger.push({
        id: newId(),
        propertyId: row.propertyId,
        date: `${row.month}-01`,
        category: item,
        amount,
        description: imported ? importDescription : sheetDescription,
        source: imported ? 'pm-report' : 'sheet',
        sourceRef: row.sourceRef,
        createdAt: row.updatedAt ?? now(),
      })
    }
  }
  return {
    properties: rest.properties ?? [],
    balances: rest.balances ?? [],
    loans: rest.loans ?? [],
    ledger,
    ...(rest.investmentDscr ? { investmentDscr: rest.investmentDscr } : {}),
    ...(rest.investmentReports ? { investmentReports: rest.investmentReports } : {}),
    ...(rest.samplesSeeded !== undefined ? { samplesSeeded: rest.samplesSeeded } : {}),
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
    if (raw) data = migrate(JSON.parse(raw) as StoredData)
  } catch {
    // Unreadable saved data: start fresh.
  }
  return withSamples(data)
}

export function saveData(data: RealEstateData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export type ParsedFile =
  | { kind: 'backup'; data: RealEstateData }
  | { kind: 'loans'; properties: Property[]; loans: Loan[] }

/**
 * Reads a file picked with Restore backup:
 *   - a full backup (current or older format) replaces everything;
 *   - a loans file (properties + loans, no ledger) is merged in.
 * Returns null if it is neither.
 */
export function parseFile(value: unknown): ParsedFile | null {
  const v = value as StoredData
  if (!v || typeof v !== 'object' || !Array.isArray(v.properties)) return null
  if (Array.isArray(v.ledger) || Array.isArray(v.cashFlows))
    return { kind: 'backup', data: { ...migrate(v), samplesSeeded: true } }
  if (Array.isArray(v.loans)) return { kind: 'loans', properties: v.properties, loans: v.loans }
  return null
}

/** Reads a full backup file (current or older format). Returns null if it isn't one. */
export function parseBackup(value: unknown): RealEstateData | null {
  const parsed = parseFile(value)
  return parsed?.kind === 'backup' ? parsed.data : null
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
