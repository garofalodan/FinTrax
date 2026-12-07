import { useMemo } from 'react'
import { MoneyCell } from '../../components/MoneyCell'
import {
  DEBT_ITEMS,
  EXPENSE_ITEMS,
  INCOME_ITEMS,
  MONTH_LABELS,
  combineAmounts,
  monthsOfYear,
  totalsFor,
  type CashFlowTotals,
} from '../../lib/cashflow'
import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import type { LineItem, MonthlyCashFlow, Property } from '../../types/realEstate'

interface Props {
  property: Property
  year: number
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

export function CashFlowSheet({ property, year }: Props) {
  const { data, dispatch } = useRealEstate()
  const months = monthsOfYear(year)

  const byMonth = useMemo(() => {
    const map = new Map<string, MonthlyCashFlow>()
    for (const row of data.cashFlows) {
      if (row.propertyId === property.id && row.month.startsWith(`${year}-`)) map.set(row.month, row)
    }
    return map
  }, [data.cashFlows, property.id, year])

  const monthTotals = months.map((m) => totalsFor(byMonth.get(m)?.amounts ?? {}))
  const yearAmounts = combineAmounts([...byMonth.values()])
  const yearTotals = totalsFor(yearAmounts)

  return (
    <div className="sheet-wrap">
      <table className="sheet">
        <thead>
          <tr>
            <th className="sticky-col">Line item</th>
            {months.map((m, i) => {
              const row = byMonth.get(m)
              return (
                <th key={m}>
                  {MONTH_LABELS[i]}
                  {row?.source === 'pm-report' && (
                    <span className="badge" title={row.sourceRef ?? 'Imported from property manager report'}>
                      PM
                    </span>
                  )}
                </th>
              )
            })}
            <th className="total-col">{year} total</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => {
            if (row.kind === 'section') {
              return (
                <tr key={row.label} className="section-row">
                  <td className="sticky-col" colSpan={14}>
                    {row.label}
                  </td>
                </tr>
              )
            }
            if (row.kind === 'total') {
              const yearValue = row.pick(yearTotals)
              return (
                <tr key={row.label} className={row.strong ? 'total-row strong' : 'total-row'}>
                  <td className="sticky-col">{row.label}</td>
                  {monthTotals.map((t, i) => {
                    const v = row.pick(t)
                    return (
                      <td key={months[i]} className={v < 0 ? 'num negative' : 'num'}>
                        {formatMoney(v)}
                      </td>
                    )
                  })}
                  <td className={yearValue < 0 ? 'num total-col negative' : 'num total-col'}>
                    {formatMoney(yearValue)}
                  </td>
                </tr>
              )
            }
            const yearValue = yearAmounts[row.key] ?? 0
            return (
              <tr key={row.key}>
                <td className="sticky-col">{row.label}</td>
                {months.map((m, c) => (
                  <td key={m} className="cell">
                    <MoneyCell
                      row={row.row}
                      col={c}
                      label={`${row.label}, ${MONTH_LABELS[c]} ${year}`}
                      value={byMonth.get(m)?.amounts[row.key]}
                      onChange={(value) =>
                        dispatch({ type: 'setAmount', propertyId: property.id, month: m, item: row.key, value })
                      }
                    />
                  </td>
                ))}
                <td className="num total-col">{formatMoney(yearValue)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
