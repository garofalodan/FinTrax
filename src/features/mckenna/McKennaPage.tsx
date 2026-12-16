import { useState } from 'react'
import {
  DSCR_MONTHS,
  MCKENNA_INVESTMENTS,
  MISSING_REPORTS,
  dscrFor,
  debtYieldFor,
  debtYieldLevel,
  dscrLevel,
  investedTotal,
  originalTotal,
  type InvestedAmount,
  monthLabel,
  monthsUntil,
  parseDscr,
  type McKennaInvestment,
} from '../../lib/mckennaInvestments'
import { useRealEstate } from '../../lib/realEstateStore'

const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const fmt = (v: number | undefined) => (v === undefined ? '' : `${v.toFixed(2)}x`)

/** McKenna Capital passive investments: loan maturity and DSCR for the last three reports. */
export function McKennaPage() {
  const { data } = useRealEstate()
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const edits = data.investmentDscr ?? []
  const rows = [...MCKENNA_INVESTMENTS].sort((a, b) => a.maturity.localeCompare(b.maturity))
  const latest = DSCR_MONTHS[DSCR_MONTHS.length - 1]

  const latestValues = rows.map((r) => dscrFor(r, latest, edits).value).filter((v): v is number => v !== undefined)
  const below1 = latestValues.filter((v) => v < 1).length
  const within12 = rows.filter((r) => monthsUntil(r.maturity, today) <= 12).length
  const next = rows[0]
  const totalInvested = rows.reduce((sum, r) => sum + investedTotal(r), 0)
  const totalOriginal = rows.reduce((sum, r) => sum + originalTotal(r), 0)

  return (
    <div className="page">
      <div className="stats">
        <Stat label="Investments" value={String(rows.length)} />
        <Stat label="Original investment" value={usd(totalOriginal)} />
        <Stat label="Final investment" value={usd(totalInvested)} />
        <Stat label={`DSCR below 1.00x (${monthLabel(latest)})`} value={`${below1} of ${latestValues.length}`} />
        <Stat label="Loans maturing within 12 months" value={String(within12)} />
        {next && <Stat label="Next maturity" value={`${monthLabel(next.maturity)} · ${next.name}`} />}
      </div>
      <p className="hint">
        DSCR (debt service coverage ratio) is net operating income ÷ debt payments, trailing 12 months, from page 3 of
        each monthly investor report emailed by McKenna Capital. Below 1.00x the property is not covering its loan
        payments from operations; lenders usually want 1.20–1.25x. Debt yield is T12 NOI ÷ loan amount (hover a cell for the numbers); lenders currently want about 9% or more to refinance or extend a single property, and the Nov 2026 portfolio loan was sized at 6.5%. It isn't editable here. Click a DSCR cell to correct it or add the next
        month. Sorted by loan maturity, soonest first.
      </p>
      <div className="sheet-wrap">
        <table className="sheet mckenna">
          <thead>
            <tr>
              <th className="sticky-col">Investment</th>
              <th>Original investment</th>
              <th>Final investment</th>
              <th>Loan matures</th>
              <th>Months left</th>
              <th>Fully extended</th>
              <th className="notes-col">Loan notes</th>
              {DSCR_MONTHS.map((m) => (
                <th key={m} title="DSCR on top; debt yield (T12 NOI ÷ loan amount) underneath">
                  <div>{monthLabel(m)}</div>
                  <div className="muted small-text">DSCR · debt yield</div>
                </th>
              ))}
              <th title={`Change from ${monthLabel(DSCR_MONTHS[0])} to ${monthLabel(latest)}`}>Trend</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.id} investment={r} today={today} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Row({ investment, today }: { investment: McKennaInvestment; today: string }) {
  const { data } = useRealEstate()
  const edits = data.investmentDscr ?? []
  const values = DSCR_MONTHS.map((m) => dscrFor(investment, m, edits).value)
  const first = values.find((v) => v !== undefined)
  const last = [...values].reverse().find((v) => v !== undefined)
  const change = first !== undefined && last !== undefined && values.filter((v) => v !== undefined).length > 1 ? last - first : undefined
  const left = monthsUntil(investment.maturity, today)

  return (
    <tr>
      <td className="sticky-col">
        <div className="strong-text">{investment.name}</div>
        <div className="muted small-text">{investment.location}</div>
      </td>
      <AmountCell amounts={investment.original ?? investment.invested} />
      <AmountCell amounts={investment.invested} />
      <td className="num">{monthLabel(investment.maturity)}</td>
      <td className={left <= 6 ? 'num negative strong-text' : left <= 12 ? 'num dscr-watch' : 'num'}>
        {left < 0 ? 'Past due' : left}
      </td>
      <td className="num">{investment.fullyExtended ? monthLabel(investment.fullyExtended) : '—'}</td>
      <td className="notes-col">{investment.loanNote}</td>
      {DSCR_MONTHS.map((m) => (
        <DscrCell key={m} investment={investment} month={m} />
      ))}
      <td className={change === undefined ? 'num muted' : change < 0 ? 'num negative' : 'num'}>
        {change === undefined ? '—' : `${change > 0 ? '▲' : change < 0 ? '▼' : '■'} ${Math.abs(change).toFixed(2)}`}
      </td>
    </tr>
  )
}

function DscrCell({ investment, month }: { investment: McKennaInvestment; month: string }) {
  const { data, dispatch } = useRealEstate()
  const { value, edited } = dscrFor(investment, month, data.investmentDscr)
  const [draft, setDraft] = useState<string | null>(null)
  const missing = MISSING_REPORTS[investment.id]?.includes(month)
  const invalid = draft !== null && parseDscr(draft) === null
  const level = value === undefined ? undefined : dscrLevel(value)

  const commit = () => {
    if (draft === null) return
    const parsed = parseDscr(draft)
    if (parsed === null) return
    const reported = investment.reported[month]
    // Typing the reported number back (or clearing an edit) drops the override.
    const next = parsed === undefined || parsed === reported ? undefined : parsed
    if (next !== undefined || edited) {
      dispatch({ type: 'setInvestmentDscr', investmentId: investment.id, month, value: next })
    }
    setDraft(null)
  }

  return (
    <td
      className={`cell dscr-${level ?? 'none'}`}
      title={
        missing
          ? `No ${monthLabel(month)} report email was found for ${investment.name}`
          : edited
            ? `Edited here. The report said ${fmt(investment.reported[month]) || 'nothing'}.`
            : undefined
      }
    >
      <input
        className={invalid ? 'cell-input invalid' : 'cell-input'}
        value={draft ?? fmt(value)}
        placeholder={missing ? 'no report' : '—'}
        aria-label={`${investment.name} DSCR ${monthLabel(month)}`}
        onFocus={() => setDraft(value === undefined ? '' : value.toFixed(2))}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'Escape') setDraft(null)
        }}
      />
      {edited && <span className="badge">edited</span>}
      <DebtYield investment={investment} month={month} />
    </td>
  )
}

function DebtYield({ investment, month }: { investment: McKennaInvestment; month: string }) {
  const value = debtYieldFor(investment, month)
  const inputs = investment.debtYieldInputs[month]
  if (value === undefined || !inputs) return <div className="debt-yield muted">—</div>
  return (
    <div
      className={`debt-yield debt-yield-${debtYieldLevel(value)}`}
      title={`Debt yield: T12 NOI ${usd(inputs.noi)} ÷ loan ${usd(inputs.loan)}`}
    >
      {value.toFixed(1)}% DY
    </div>
  )
}

function AmountCell({ amounts }: { amounts: InvestedAmount[] }) {
  const total = amounts.reduce((sum, i) => sum + i.amount, 0)
  return (
    <td className="num">
      <div>{usd(total)}</div>
      {amounts.length > 1 ? (
        amounts.map((i) => (
          <div key={i.shareClass} className="muted small-text">
            Class {i.shareClass} {usd(i.amount)}
          </div>
        ))
      ) : (
        <div className="muted small-text">Class {amounts[0]?.shareClass}</div>
      )}
    </td>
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
