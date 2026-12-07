import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { MoneyCell } from '../../components/MoneyCell'
import { ALL_ITEMS, amountsFromEntries, categoryInfo, totalsFor, type CategoryGroup } from '../../lib/cashflow'
import { formatMoney, parseMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import type { DataSource, LedgerEntry, LineItem, Property } from '../../types/realEstate'

interface Props {
  properties: Property[]
  years: number[]
}

const GROUPS: CategoryGroup[] = ['Income', 'Operating expenses', 'Mortgage']

const SOURCE_LABELS: Record<DataSource, string> = {
  manual: 'Manual',
  sheet: 'Cash Flow sheet',
  'pm-report': 'PM report',
}

function CategoryOptions() {
  return (
    <>
      {GROUPS.map((g) => (
        <optgroup key={g} label={g}>
          {ALL_ITEMS.filter((i) => i.group === g).map((i) => (
            <option key={i.key} value={i.key}>
              {i.label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

/** A text cell that saves when you leave it or press Enter. */
function TextCell({ value, onSave, label }: { value: string; onSave: (v: string) => void; label: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft !== value) onSave(draft)
    setDraft(null)
  }
  return (
    <input
      className="cell-input text"
      aria-label={label}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
    />
  )
}

const today = () => new Date().toISOString().slice(0, 10)

/**
 * Every journal entry for the selected properties and years, newest first.
 * The top row adds a new entry; every other cell can be edited in place.
 * Cash Flow, ROI and the summaries are all totals of these entries.
 */
export function LedgerTable({ properties, years }: Props) {
  const { data, dispatch } = useRealEstate()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<LineItem | ''>('')
  const [notice, setNotice] = useState('')

  // New entry row
  const [date, setDate] = useState(() => {
    const latest = Math.max(...years)
    return String(latest) === today().slice(0, 4) ? today() : `${latest}-01-01`
  })
  const [propertyId, setPropertyId] = useState(properties[0]?.id ?? '')
  const [newCategory, setNewCategory] = useState<LineItem>('rent')
  const [description, setDescription] = useState('')
  const [payee, setPayee] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')

  const names = useMemo(() => new Map(data.properties.map((p) => [p.id, p.name])), [data.properties])

  const rows = useMemo(() => {
    const ids = new Set(properties.map((p) => p.id))
    const yearSet = new Set(years.map(String))
    const q = search.trim().toLowerCase()
    return data.ledger
      .filter((e) => ids.has(e.propertyId) && yearSet.has(e.date.slice(0, 4)))
      .filter((e) => !category || e.category === category)
      .filter(
        (e) =>
          !q ||
          [e.description, e.payee, e.sourceRef, categoryInfo(e.category).label, names.get(e.propertyId)]
            .filter(Boolean)
            .some((t) => t!.toLowerCase().includes(q)),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [data.ledger, properties, years, search, category, names])

  const totals = totalsFor(amountsFromEntries(rows))
  const effectivePropertyId = properties.some((p) => p.id === propertyId) ? propertyId : properties[0]?.id

  const add = (e: FormEvent) => {
    e.preventDefault()
    const value = parseMoney(amount)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Pick a date.')
    if (value === null || value === undefined || value === 0) return setError('Enter an amount.')
    if (!effectivePropertyId) return setError('Pick a property.')
    dispatch({
      type: 'addEntry',
      entry: {
        propertyId: effectivePropertyId,
        date,
        category: newCategory,
        amount: value,
        description: description.trim() || categoryInfo(newCategory).label,
        payee: payee.trim() || undefined,
        source: 'manual',
      },
    })
    setError('')
    setDescription('')
    setPayee('')
    setAmount('')
    const hidden = !years.map(String).includes(date.slice(0, 4)) || (category && category !== newCategory)
    setNotice(hidden ? 'Entry added. It is outside the current filters, so it is not shown below.' : '')
  }

  const update = (id: string, changes: Partial<LedgerEntry>) => dispatch({ type: 'updateEntry', id, changes })

  return (
    <>
      <p className="hint">
        Every money movement for the selected properties and years. Add an entry in the top row; click any cell to
        change it. Cash Flow, Balance Sheet totals and ROI all add up these entries.
      </p>

      <div className="ledger-filters">
        <input
          className="search"
          type="search"
          placeholder="Search description, payee, category…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={category} onChange={(e) => setCategory(e.target.value as LineItem | '')}>
          <option value="">All categories</option>
          <CategoryOptions />
        </select>
        <span className="muted">
          {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      <form onSubmit={add} id="new-entry" />
      <div className="sheet-wrap">
        <table className="sheet ledger">
          <thead>
            <tr>
              <th>Date</th>
              <th>Property</th>
              <th>Category</th>
              <th className="wide">Description</th>
              <th>Payee / vendor</th>
              <th>Amount</th>
              <th>Source</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            <tr className="new-row">
              <td className="cell">
                <input
                  form="new-entry"
                  className="cell-input text"
                  type="date"
                  aria-label="New entry date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </td>
              <td className="cell">
                <select
                  form="new-entry"
                  className="cell-input text"
                  aria-label="New entry property"
                  value={effectivePropertyId}
                  onChange={(e) => setPropertyId(e.target.value)}
                >
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </td>
              <td className="cell">
                <select
                  form="new-entry"
                  className="cell-input text"
                  aria-label="New entry category"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as LineItem)}
                >
                  <CategoryOptions />
                </select>
              </td>
              <td className="cell">
                <input
                  form="new-entry"
                  className="cell-input text"
                  placeholder="New entry: description"
                  aria-label="New entry description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </td>
              <td className="cell">
                <input
                  form="new-entry"
                  className="cell-input text"
                  placeholder="Optional"
                  aria-label="New entry payee"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                />
              </td>
              <td className="cell">
                <input
                  form="new-entry"
                  className="cell-input"
                  inputMode="decimal"
                  placeholder="$0.00"
                  aria-label="New entry amount"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </td>
              <td colSpan={2} className="cell add-cell">
                <button form="new-entry" type="submit" className="small">
                  + Add entry
                </button>
              </td>
            </tr>
            {(error || notice) && (
              <tr className="notice-row">
                <td colSpan={8} className={error ? 'error' : 'muted'}>
                  {error || notice}
                </td>
              </tr>
            )}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="muted empty-row">
                  No entries for these properties and years yet.
                </td>
              </tr>
            )}
            {rows.map((e, r) => (
              <tr key={e.id}>
                <td className="cell">
                  <input
                    className="cell-input text"
                    type="date"
                    aria-label="Date"
                    value={e.date}
                    onChange={(ev) => /^\d{4}-\d{2}-\d{2}$/.test(ev.target.value) && update(e.id, { date: ev.target.value })}
                  />
                </td>
                <td className="cell">
                  <select
                    className="cell-input text"
                    aria-label="Property"
                    value={e.propertyId}
                    onChange={(ev) => update(e.id, { propertyId: ev.target.value })}
                  >
                    {data.properties.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="cell">
                  <select
                    className="cell-input text"
                    aria-label="Category"
                    value={e.category}
                    onChange={(ev) => update(e.id, { category: ev.target.value as LineItem })}
                  >
                    <CategoryOptions />
                  </select>
                </td>
                <td className="cell">
                  <TextCell
                    label="Description"
                    value={e.description}
                    onSave={(v) => update(e.id, { description: v })}
                  />
                </td>
                <td className="cell">
                  <TextCell
                    label="Payee"
                    value={e.payee ?? ''}
                    onSave={(v) => update(e.id, { payee: v.trim() || undefined })}
                  />
                </td>
                <td className="cell">
                  <MoneyCell
                    row={r}
                    col={0}
                    label="Amount"
                    value={e.amount}
                    onChange={(v) => v !== undefined && v !== 0 && update(e.id, { amount: v })}
                  />
                </td>
                <td title={e.sourceRef}>
                  <span className={`source source-${e.source}`}>{SOURCE_LABELS[e.source]}</span>
                </td>
                <td className="cell">
                  <button
                    className="icon-button"
                    aria-label="Delete entry"
                    title="Delete entry"
                    onClick={() => {
                      if (window.confirm(`Delete "${e.description}" (${formatMoney(e.amount)})?`))
                        dispatch({ type: 'deleteEntry', id: e.id })
                    }}
                  >
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="stats ledger-totals">
        <Total label="Income">{totals.income}</Total>
        <Total label="Operating expenses">{totals.operatingExpenses}</Total>
        <Total label="Mortgage payments">{totals.debtService}</Total>
        <Total label="Net cash flow">{totals.netCashFlow}</Total>
      </div>
    </>
  )
}

function Total({ label, children }: { label: string; children: number }): ReactNode {
  return (
    <div className="stat">
      <div className="stat-label">
        {label} <span className="muted">(shown entries)</span>
      </div>
      <div className={children < 0 ? 'stat-value negative' : 'stat-value'}>{formatMoney(children)}</div>
    </div>
  )
}
