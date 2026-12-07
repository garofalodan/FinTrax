import { Fragment } from 'react'
import { MoneyCell } from '../../components/MoneyCell'
import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import { balanceAt, yearEndDate } from '../../lib/roi'
import type { Property } from '../../types/realEstate'

interface Props {
  properties: Property[]
  years: number[]
}

const moneyOrBlank = (v: number | undefined, extra = '') => (
  <td className={`num${extra}${v !== undefined && v < 0 ? ' negative' : ''}`}>
    {v === undefined ? '' : formatMoney(v)}
  </td>
)

/** Year-end market value, loan balance and equity for each selected property. */
export function BalanceSheet({ properties, years }: Props) {
  const { data, dispatch } = useRealEstate()
  const sortedYears = [...years].sort((a, b) => a - b)

  const totals = sortedYears.map((year) => {
    let value = 0
    let loan = 0
    let any = false
    for (const p of properties) {
      const b = balanceAt(data.balances, p.id, year)
      if (b) {
        any = true
        value += b.marketValue
        loan += b.loanBalance
      }
    }
    return any ? { value, loan, equity: value - loan } : undefined
  })

  return (
    <>
      <p className="hint">
        Enter each property&rsquo;s estimated market value and remaining loan balance as of December 31. Equity is
        calculated for you, and the ROI tab uses these numbers for appreciation.
      </p>
      <div className="sheet-wrap">
        <table className="sheet balance">
          <thead>
            <tr>
              <th className="sticky-col" rowSpan={2}>
                Property
              </th>
              <th rowSpan={2}>Purchase price</th>
              {sortedYears.map((y) => (
                <th key={y} colSpan={3} className="group-head">
                  Dec 31, {y}
                </th>
              ))}
            </tr>
            <tr>
              {sortedYears.map((y) => (
                <Fragment key={y}>
                  <th>Market value</th>
                  <th>Loan balance</th>
                  <th className="total-col">Equity</th>
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {properties.map((p, r) => (
              <tr key={p.id}>
                <td className="sticky-col">{p.name}</td>
                {moneyOrBlank(p.purchasePrice)}
                {sortedYears.map((y, yi) => {
                  const b = balanceAt(data.balances, p.id, y)
                  const set = (field: 'marketValue' | 'loanBalance', value: number | undefined) =>
                    dispatch({ type: 'setBalance', propertyId: p.id, date: yearEndDate(y), field, value })
                  return (
                    <Fragment key={y}>
                      <td className="cell">
                        <MoneyCell
                          row={r}
                          col={yi * 2}
                          label={`${p.name} market value ${y}`}
                          value={b?.marketValue}
                          onChange={(v) => set('marketValue', v)}
                        />
                      </td>
                      <td className="cell">
                        <MoneyCell
                          row={r}
                          col={yi * 2 + 1}
                          label={`${p.name} loan balance ${y}`}
                          value={b?.loanBalance}
                          onChange={(v) => set('loanBalance', v)}
                        />
                      </td>
                      {moneyOrBlank(b ? b.marketValue - b.loanBalance : undefined, ' total-col')}
                    </Fragment>
                  )
                })}
              </tr>
            ))}
          </tbody>
          {properties.length > 1 && (
            <tfoot>
              <tr className="total-row strong">
                <td className="sticky-col">All selected</td>
                {moneyOrBlank(
                  properties.every((p) => p.purchasePrice !== undefined)
                    ? properties.reduce((a, p) => a + (p.purchasePrice ?? 0), 0)
                    : undefined,
                )}
                {totals.map((t, i) => (
                  <Fragment key={sortedYears[i]}>
                    {moneyOrBlank(t?.value)}
                    {moneyOrBlank(t?.loan)}
                    {moneyOrBlank(t?.equity, ' total-col')}
                  </Fragment>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  )
}
