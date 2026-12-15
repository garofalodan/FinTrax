import { useRef, useState } from 'react'
import { MultiSelect } from '../../components/MultiSelect'
import { formatMoneyWhole } from '../../lib/format'
import { parseFile, useRealEstate } from '../../lib/realEstateStore'
import { cashFlowTotals } from '../../lib/roi'
import type { ID } from '../../types/realEstate'
import { AmortizationTab } from './AmortizationTab'
import { BalanceSheet } from './BalanceSheet'
import { CashFlowSheet } from './CashFlowSheet'
import { LedgerTable } from './LedgerTable'
import { McKennaTab } from './McKennaTab'
import { ManageProperties } from './ManageProperties'
import { RoiTable } from './RoiTable'

const CURRENT_YEAR = new Date().getFullYear()
const YEARS_BACK = 10

type Tab = 'cashflow' | 'ledger' | 'balance' | 'roi' | 'amortization' | 'mckenna'
const TABS: { value: Tab; label: string }[] = [
  { value: 'cashflow', label: 'Cash Flow' },
  { value: 'ledger', label: 'Ledger' },
  { value: 'balance', label: 'Balance Sheet' },
  { value: 'roi', label: 'ROI' },
  { value: 'amortization', label: 'Amortization' },
  { value: 'mckenna', label: 'McKenna Capital' },
]

export function RealEstatePage() {
  const { data, dispatch } = useRealEstate()
  const [tab, setTab] = useState<Tab>('cashflow')
  // Track what is unticked, so newly added properties show up selected.
  const [hidden, setHidden] = useState<Set<ID>>(new Set())
  const [years, setYears] = useState<number[]>([CURRENT_YEAR])
  const [managing, setManaging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const selected = data.properties.filter((p) => !hidden.has(p.id))

  const yearSet = new Set<number>(Array.from({ length: YEARS_BACK }, (_, i) => CURRENT_YEAR - i))
  for (const e of data.ledger) yearSet.add(Number(e.date.slice(0, 4)))
  for (const b of data.balances) yearSet.add(Number(b.date.slice(0, 4)))
  const yearOptions = [...yearSet].sort((a, b) => b - a).map((y) => ({ value: y, label: String(y) }))

  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fintrax-real-estate-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const restoreBackup = async (file: File) => {
    try {
      const parsed = parseFile(JSON.parse(await file.text()))
      if (!parsed) throw new Error('bad shape')
      if (parsed.kind === 'loans') {
        // A loans file only adds loan schedules; everything else stays as it is.
        if (window.confirm(`Add ${parsed.loans.length} loan schedule(s) from this file? Nothing else will change.`)) {
          dispatch({ type: 'mergeLoans', properties: parsed.properties, loans: parsed.loans })
          setTab('amortization')
        }
      } else if (window.confirm('Replace all Real Estate data in this browser with the backup?')) {
        dispatch({ type: 'replaceAll', data: parsed.data })
        setHidden(new Set())
      }
    } catch {
      window.alert('That file is not a FinTrax Real Estate backup.')
    }
  }

  const totals = cashFlowTotals(
    data,
    selected.map((p) => p.id),
    years,
  )
  const nothingSelected = selected.length === 0 || years.length === 0

  return (
    <div className="page">
      <div className="toolbar">
        {tab !== 'amortization' && tab !== 'mckenna' && (
          <>
        <MultiSelect
          label="Properties"
          noun="properties"
          options={data.properties.map((p) => ({ value: p.id, label: p.name }))}
          selected={selected.map((p) => p.id)}
          onChange={(ids) => setHidden(new Set(data.properties.map((p) => p.id).filter((id) => !ids.includes(id))))}
        />
        <MultiSelect label="Years" noun="years" options={yearOptions} selected={years} onChange={setYears} />
          </>
        )}
        <div className="spacer" />
        <button className="secondary small" onClick={() => setManaging((m) => !m)}>
          Manage properties
        </button>
        <button className="secondary small" onClick={downloadBackup}>
          Download backup
        </button>
        <button
          className="secondary small"
          title="Pick a FinTrax backup to replace everything, or a loans file to add loan schedules"
          onClick={() => fileInput.current?.click()}
        >
          Restore / import
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void restoreBackup(file)
            e.target.value = ''
          }}
        />
      </div>

      {managing && <ManageProperties onClose={() => setManaging(false)} />}

      <div className="tabs" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={tab === t.value}
            className={tab === t.value ? 'tab active' : 'tab'}
            onClick={() => setTab(t.value)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'amortization' ? (
        <AmortizationTab />
      ) : tab === 'mckenna' ? (
        <McKennaTab />
      ) : data.properties.length === 0 ? (
        <div className="card empty">
          <p>No properties yet. Use Manage properties to add your first one.</p>
        </div>
      ) : nothingSelected ? (
        <div className="card empty">
          <p>Pick at least one property and one year from the dropdowns above.</p>
        </div>
      ) : (
        <>
          {tab === 'cashflow' && (
            <>
              <div className="stats">
                <Stat label="Income" value={totals.income} />
                <Stat label="Operating expenses" value={totals.operatingExpenses} />
                <Stat label="NOI" value={totals.noi} />
                <Stat label="Mortgage payments" value={totals.debtService} />
                <Stat label="Net cash flow" value={totals.netCashFlow} />
              </div>
              <p className="hint">
                {selected.length === 1
                  ? 'Monthly totals from the Ledger, rounded to the nearest dollar. To add or change a number, use the Ledger tab.'
                  : `Showing ${selected.length} properties added together, rounded to the nearest dollar. To add or change a number, use the Ledger tab.`}
              </p>
              <CashFlowSheet properties={selected} years={years} />
            </>
          )}
          {tab === 'ledger' && <LedgerTable properties={selected} years={years} />}
          {tab === 'balance' && <BalanceSheet properties={selected} years={years} />}
          {tab === 'roi' && <RoiTable properties={selected} years={years} />}
        </>
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={value < 0 ? 'stat-value negative' : 'stat-value'}>{formatMoneyWhole(value)}</div>
    </div>
  )
}
