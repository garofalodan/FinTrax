import { useRef, useState } from 'react'
import { balanceOn, payoffReturn, schedule, yearlySummary } from '../../lib/amortization'
import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import type { ID } from '../../types/realEstate'
import { LoanForm, type LoanFormResult } from './LoanForm'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const monthYear = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`
const ret = (v: number | undefined) => (v === undefined ? '—' : `${(v * 100).toFixed(2)}%`)
const pct = (rate: number) => `${(rate * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}%`

type Mode = null | 'addLoan' | 'newProperty' | 'editLoan'

/** One property's mortgage amortization schedule. */
export function AmortizationTab() {
  const { data, dispatch } = useRealEstate()
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const firstWithLoan = data.properties.find((p) => data.loans.some((l) => l.propertyId === p.id))
  const [propertyId, setPropertyId] = useState<ID>(firstWithLoan?.id ?? data.properties[0]?.id ?? '')
  const [loanId, setLoanId] = useState<ID | null>(null)
  const [view, setView] = useState<'monthly' | 'yearly'>('yearly')
  const [mode, setMode] = useState<Mode>(null)
  const currentRow = useRef<HTMLTableRowElement>(null)

  const property = data.properties.find((p) => p.id === propertyId) ?? data.properties[0]
  const loans = data.loans.filter((l) => l.propertyId === property?.id)
  const loan = loans.find((l) => l.id === loanId) ?? loans[0]

  const rows = loan ? schedule(loan) : []
  const years = yearlySummary(rows)

  const paidRows = rows.filter((r) => r.date <= today)
  const balanceToday = balanceOn(rows, today)
  const currentNumber = paidRows.length ? paidRows[paidRows.length - 1].number : 0
  const interestPaid = paidRows.reduce((s, r) => s + r.interest, 0)
  const interestLeft = rows.reduce((s, r) => s + r.interest, 0) - interestPaid
  const thisYear = Number(today.slice(0, 4))

  const finish = (result: LoanFormResult) => {
    if (result.kind === 'newProperty') {
      const id = crypto.randomUUID()
      dispatch({ type: 'addPropertyWithLoan', propertyId: id, property: result.property, loan: result.loan })
      setPropertyId(id)
      setLoanId(null)
    } else if (mode === 'editLoan' && loan) {
      dispatch({ type: 'updateLoan', id: loan.id, changes: result.loan })
    } else {
      dispatch({ type: 'addLoan', loan: result.loan })
      setLoanId(null)
    }
    setMode(null)
  }

  return (
    <>
      <div className="amort-toolbar">
        <label className="inline">
          Property
          <select
            value={property?.id ?? ''}
            onChange={(e) => {
              setPropertyId(e.target.value)
              setLoanId(null)
              setMode(null)
            }}
          >
            {data.properties.map((p) => {
              const count = data.loans.filter((l) => l.propertyId === p.id).length
              return (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {count === 0 ? ' (no loan)' : count > 1 ? ` (${count} loans)` : ''}
                </option>
              )
            })}
          </select>
        </label>
        {loans.length > 1 && (
          <label className="inline">
            Loan
            <select value={loan?.id} onChange={(e) => setLoanId(e.target.value)}>
              {loans.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="spacer" />
        {loan && (
          <>
            <button className="secondary small" onClick={() => setMode('editLoan')}>
              Edit loan
            </button>
            <button
              className="secondary small"
              onClick={() => {
                if (window.confirm(`Delete "${loan.name}" for ${property?.name}?`)) {
                  dispatch({ type: 'deleteLoan', id: loan.id })
                  setLoanId(null)
                }
              }}
            >
              Delete loan
            </button>
          </>
        )}
        {property && (
          <button className="secondary small" onClick={() => setMode('addLoan')}>
            + Add loan to this property
          </button>
        )}
        <button className="small" onClick={() => setMode('newProperty')}>
          + New property with loan
        </button>
      </div>

      {mode && (
        <LoanForm
          key={`${mode}-${loan?.id ?? ''}`}
          mode={mode === 'newProperty' ? 'newProperty' : 'existing'}
          propertyId={property?.id}
          initial={mode === 'editLoan' ? loan : undefined}
          onSubmit={finish}
          onCancel={() => setMode(null)}
        />
      )}

      {!loan ? (
        !mode && (
          <div className="card empty">
            <p>
              {property
                ? `No loan entered for ${property.name} yet. Use “+ Add loan to this property” to create its schedule.`
                : 'No properties yet. Use “+ New property with loan” to add one.'}
            </p>
          </div>
        )
      ) : (
        <>
          <div className="stats">
            <Stat label="Original loan" value={formatMoney(loan.originalPrincipal)} />
            <Stat label="Rate · term" value={`${pct(loan.annualRate)} · ${loan.termMonths / 12} yrs`} />
            <Stat label="Monthly principal + interest" value={formatMoney(rows[0]?.payment ?? 0)} />
            <Stat
              label={loan.monthlyEscrow ? `Total with ${formatMoney(loan.monthlyEscrow)} escrow` : 'Total monthly payment'}
              value={formatMoney(rows[0]?.totalPayment ?? 0)}
            />
            <Stat label={`Balance today (after payment ${currentNumber})`} value={formatMoney(balanceToday)} />
            <Stat label="Interest still to pay" value={formatMoney(interestLeft)} />
            <Stat label="Payoff return today" value={ret(payoffReturn(rows[0]?.payment ?? 0, balanceToday))} />
          </div>
          <p className="hint">
            {loan.lender ? `${loan.lender} · ` : ''}First payment {monthYear(loan.firstPaymentDate)}, last payment{' '}
            {monthYear(rows[rows.length - 1].date)}. Payments made so far: {currentNumber} of {rows.length}; principal paid{' '}
            {formatMoney(loan.originalPrincipal - balanceToday)}, interest paid {formatMoney(interestPaid)}.
            {loan.notes ? ` ${loan.notes}` : ''} Payoff Return = principal + interest × 12 ÷ remaining balance: the
            yearly return from paying the loan off now.
          </p>

          <div className="sheet-tools">
            <div className="segmented" role="tablist">
              <button className={view === 'yearly' ? 'active' : ''} onClick={() => setView('yearly')}>
                By year
              </button>
              <button className={view === 'monthly' ? 'active' : ''} onClick={() => setView('monthly')}>
                Every payment
              </button>
            </div>
            <button
              className="link"
              onClick={() => currentRow.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })}
            >
              Jump to today
            </button>
          </div>

          <div className="sheet-wrap tall">
            {view === 'yearly' ? (
              <table className="sheet amort">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Payments</th>
                    <th>Interest</th>
                    <th>Principal</th>
                    <th>Escrow</th>
                    <th>Total paid</th>
                    <th>Balance at year end</th>
                    <th title="Principal + interest × 12 ÷ balance at year end">Payoff Return</th>
                  </tr>
                </thead>
                <tbody>
                  {years.map((y) => (
                    <tr
                      key={y.year}
                      ref={y.year === thisYear ? currentRow : undefined}
                      className={y.year === thisYear ? 'current-row' : y.year < thisYear ? 'past-row' : undefined}
                    >
                      <td>{y.year}</td>
                      <td className="num">{y.payments}</td>
                      <td className="num">{formatMoney(y.interest)}</td>
                      <td className="num">{formatMoney(y.principal)}</td>
                      <td className="num">{formatMoney(y.escrow)}</td>
                      <td className="num">{formatMoney(y.totalPayment)}</td>
                      <td className="num total-col">{formatMoney(y.endingBalance)}</td>
                      <td className="num">{ret(y.payoffReturn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="sheet amort">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Date</th>
                    <th>Beginning balance</th>
                    <th>Principal + interest</th>
                    <th>Interest</th>
                    <th>Principal</th>
                    <th>Escrow</th>
                    <th>Total payment</th>
                    <th>Ending balance</th>
                    <th title="Principal + interest × 12 ÷ ending balance">Payoff Return</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.number}
                      ref={r.number === Math.max(1, currentNumber) ? currentRow : undefined}
                      className={
                        r.number === currentNumber ? 'current-row' : r.number < currentNumber ? 'past-row' : undefined
                      }
                    >
                      <td className="num">{r.number}</td>
                      <td>{monthYear(r.date)}</td>
                      <td className="num">{formatMoney(r.beginningBalance)}</td>
                      <td className="num">{formatMoney(r.payment)}</td>
                      <td className="num">{formatMoney(r.interest)}</td>
                      <td className="num">{formatMoney(r.principal)}</td>
                      <td className="num">{formatMoney(r.escrow)}</td>
                      <td className="num">{formatMoney(r.totalPayment)}</td>
                      <td className="num total-col">{formatMoney(r.endingBalance)}</td>
                      <td className="num">{ret(r.payoffReturn)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}
