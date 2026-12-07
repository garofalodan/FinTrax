import { useState } from 'react'
import { combineAmounts, totalsFor } from '../../lib/cashflow'
import { formatMoney } from '../../lib/format'
import { propertyTypeLabel } from '../../lib/propertyTypes'
import { useRealEstate } from '../../lib/realEstateStore'
import type { ID } from '../../types/realEstate'
import { PropertyForm } from './PropertyForm'

interface Props {
  year: number
  onOpen: (id: ID) => void
}

export function PropertyList({ year, onOpen }: Props) {
  const { data, dispatch } = useRealEstate()
  const [adding, setAdding] = useState(false)

  const rows = data.properties.map((p) => {
    const months = data.cashFlows.filter((c) => c.propertyId === p.id && c.month.startsWith(`${year}-`))
    return { property: p, totals: totalsFor(combineAmounts(months)) }
  })
  const portfolio = rows.reduce(
    (acc, r) => ({
      income: acc.income + r.totals.income,
      expenses: acc.expenses + r.totals.operatingExpenses,
      debt: acc.debt + r.totals.debtService,
      net: acc.net + r.totals.netCashFlow,
    }),
    { income: 0, expenses: 0, debt: 0, net: 0 },
  )

  return (
    <section>
      <div className="section-head">
        <h2>Properties</h2>
        {!adding && <button onClick={() => setAdding(true)}>+ Add property</button>}
      </div>

      {adding && (
        <PropertyForm
          submitLabel="Add property"
          onCancel={() => setAdding(false)}
          onSubmit={(property) => {
            dispatch({ type: 'addProperty', property })
            setAdding(false)
          }}
        />
      )}

      {rows.length === 0 && !adding ? (
        <div className="card empty">
          <p>No properties yet. Add your first rental to start tracking monthly cash flow.</p>
        </div>
      ) : (
        rows.length > 0 && (
          <div className="sheet-wrap">
            <table className="list-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Type</th>
                  <th className="num">{year} income</th>
                  <th className="num">{year} expenses</th>
                  <th className="num">{year} mortgage</th>
                  <th className="num">{year} net cash flow</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ property: p, totals }) => (
                  <tr key={p.id} className="clickable" onClick={() => onOpen(p.id)}>
                    <td>
                      <button className="link" onClick={() => onOpen(p.id)}>
                        {p.name}
                      </button>
                      {p.address && <div className="muted">{p.address}</div>}
                    </td>
                    <td>
                      {propertyTypeLabel(p.type)}
                      {p.units > 1 && <span className="muted"> · {p.units} units</span>}
                    </td>
                    <td className="num">{formatMoney(totals.income)}</td>
                    <td className="num">{formatMoney(totals.operatingExpenses)}</td>
                    <td className="num">{formatMoney(totals.debtService)}</td>
                    <td className={totals.netCashFlow < 0 ? 'num negative' : 'num'}>
                      {formatMoney(totals.netCashFlow)}
                    </td>
                  </tr>
                ))}
              </tbody>
              {rows.length > 1 && (
                <tfoot>
                  <tr>
                    <td colSpan={2}>All properties</td>
                    <td className="num">{formatMoney(portfolio.income)}</td>
                    <td className="num">{formatMoney(portfolio.expenses)}</td>
                    <td className="num">{formatMoney(portfolio.debt)}</td>
                    <td className={portfolio.net < 0 ? 'num negative' : 'num'}>{formatMoney(portfolio.net)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )
      )}
    </section>
  )
}
