import { Fragment, useMemo } from 'react'
import { MoneyCell } from '../../components/MoneyCell'
import {
  DEBT_ITEMS,
  EXPENSE_ITEMS,
  INCOME_ITEMS,
  MONTH_LABELS,
  amountsFromEntries,
  monthsOfYear,
  totalsFor,
  type CashFlowTotals,
} from '../../lib/cashflow'
import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import type { LedgerEntry, LineItem, Property } from '../../types/realEstate'

interface Props {
  properties: Property[]
  years: number[]
}

type SheetRow =
  | { kind: 'section'; label: string }
  | { kind: 'input'; key: LineItem; label: string; row: number }
  | { kind: 'total'; label: string; pick: (t: CashFlowTotals) => number; strong?: boolean }

let inputIndex = 0
const input = (item: { key: LineItem; label: string }): SheetRow => ({ kind: 'input', ...item, row: inputIndex++ })

const ROWS: SheetRow[] = [
  { kind: 'section', label: 'Income' },
  ...INCOME_ITEMS.map(input),
  { kind: 'total', label: 'Total income', pick: (t) => t.income },
  { kind: 'section', label: 'Operating expenses' },
  ...EXPENSE_ITEMS.map(input),
  { kind: 'total', label: 'Total operating expenses', pick: (t) => t.operatingExpenses },
  { kind: 'total', label: 'Net operating income (NOI)', pick: (t) => t.noi, strong: true },
  { kind: 'section', label: 'Mortgage' },
  ...DEBT_ITEMS.map(input),
  { kind: 'total', label: 'Total mortgage payments', pick: (t) => t.debtService },
  { kind: 'total', label: 'Net cash flow', pick: (t) => t.netCashFlow, strong: true },
]

const money = (v: number, extra = '') => (
  <td className={`num${extra}${v < 0 ? ' negative' : ''}`}>{formatMoney(v)}</td>
)

/**
 * The monthly cash flow spreadsheet. With one property selected the cells can
 * be edited; with several, it shows their combined numbers (read only).
 * Each selected year gets 12 month columns, plus a year total when several years are shown.
 */
export function CashFlowSheet({ properties, years }: Props) {
  const { data, dispatch } = useRealEstate()
  const editable = properties.length === 1
  const sortedYears = [...years].sort((a, b) => a - b)
  const multiYear = sortedYears.length > 1

  // Combined amounts for every month, across the selected properties.
  const { byMonth, imported } = useMemo(() => {
    const ids = new Set(properties.map((p) => p.id))
    const entriesByMonth = new Map<string, LedgerEntry[]>()
    for (const e of data.ledger) {
      if (!ids.has(e.propertyId)) continue
      const month = e.date.slice(0, 7)
      entriesByMonth.set(month, [...(entriesByMonth.get(month) ?? []), e])
    }
    const byMonth = new Map<string, Partial<Record<LineItem, number>>>()
    // Months that include lines from a property manager report, with the report names.
    const imported = new Map<string, string>()
    for (const [month, entries] of entriesByMonth) {
      byMonth.set(month, amountsFromEntries(entries))
      const refs = [...new Set(entries.filter((e) => e.source === 'pm-report').map((e) => e.sourceRef ?? 'PM report'))]
      if (refs.length) imported.set(month, refs.join('; '))
    }
    return { byMonth, imported }
  }, [data.ledger, properties])

  const yearMonths = sortedYears.map((y) => ({ year: y, months: monthsOfYear(y) }))
  const amountsFor = (months: string[]) => {
    const out: Partial<Record<LineItem, number>> = {}
    for (const m of months)
      for (const [k, v] of Object.entries(byMonth.get(m) ?? {}) as [LineItem, number][]) out[k] = (out[k] ?? 0) + v
    return out
  }
  const yearAmounts = new Map(yearMonths.map(({ year, months }) => [year, amountsFor(months)]))
  const grandAmounts = amountsFor(yearMonths.flatMap((y) => y.months))
  const totalCols = 1 + yearMonths.length * (multiYear ? 13 : 12) + 1

  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <thead>
          <tr>
            <th className="sticky-col">Line item</th>
            {yearMonths.map(({ year, months }) => (
              <Fragment key={year}>
                {months.map((m, i) => {
                  const importedFrom = editable ? imported.get(m) : undefined
                  return (
                    <th key={m}>
                      {MONTH_LABELS[i]}
                      {multiYear && <span className="year-tag"> &rsquo;{String(year).slice(2)}</span>}
                      {importedFrom && (
                        <span className="badge" title={`Includes property manager report: ${importedFrom}`}>
                          PM
                        </span>
                      )}
                    </th>
                  )
                })}
                {multiYear && <th className="total-col">{year} total</th>}
              </Fragment>
            ))}
            <th className="total-col">{multiYear ? 'All years' : `${sortedYears[0]} total`}</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            if (row.kind === 'section') {
              return (
                <tr key={row.label} className="section-row">
                  <td className="sticky-col" colSpan={totalCols}>
                    {row.label}
                  </td>
                </tr>
              )
            }
            if (row.kind === 'total') {
              return (
                <tr key={row.label} className={row.strong ? 'total-row strong' : 'total-row'}>
                  <td className="sticky-col">{row.label}</td>
                  {yearMonths.map(({ year, months }) => (
                    <Fragment key={year}>
                      {months.map((m) => (
                        <Fragment key={m}>{money(row.pick(totalsFor(byMonth.get(m) ?? {})))}</Fragment>
                      ))}
                      {multiYear && money(row.pick(totalsFor(yearAmounts.get(year) ?? {})), ' total-col')}
                    </Fragment>
                  ))}
                  {money(row.pick(totalsFor(grandAmounts)), ' total-col')}
                </tr>
              )
            }
            return (
              <tr key={row.key}>
                <td className="sticky-col">{row.label}</td>
                {yearMonths.map(({ year, months }, yi) => (
                  <Fragment key={year}>
                    {months.map((m, mi) => {
                      const value = byMonth.get(m)?.[row.key]
                      return editable ? (
                        <td key={m} className="cell">
                          <MoneyCell
                            row={row.row}
                            col={yi * 12 + mi}
                            label={`${row.label}, ${MONTH_LABELS[mi]} ${year}`}
                            value={value}
                            onChange={(v) =>
                              dispatch({ type: 'setAmount', propertyId: properties[0].id, month: m, item: row.key, value: v })
                            }
                          />
                        </td>
                      ) : (
                        <td key={m} className="num">
                          {value !== undefined ? formatMoney(value) : ''}
                        </td>
                      )
                    })}
                    {multiYear && money(yearAmounts.get(year)?.[row.key] ?? 0, ' total-col')}
                  </Fragment>
                ))}
                {money(grandAmounts[row.key] ?? 0, ' total-col')}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
