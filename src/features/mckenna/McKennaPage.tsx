import { useState } from 'react'
import { MultiSelect } from '../../components/MultiSelect'
import { McKennaRefresh } from './McKennaRefresh'
import {
  MCKENNA_INVESTMENTS,
  MISSING_REPORTS,
  dscrFor,
  debtYieldFor,
  debtYieldInputsFor,
  loanTermsFor,
  reportedDscr,
  reportMonths,
  debtYieldLevel,
  dscrLevel,
  DSCR_TARGET,
  DEBT_YIELD_LOW,
  DEBT_YIELD_TARGET,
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
  const reports = data.investmentReports ?? []
  const allMonths = reportMonths(reports)
  const [months, setMonths] = useState<string[]>(() => allMonths.slice(-2))
  const edits = data.investmentDscr ?? []
  const rows = [...MCKENNA_INVESTMENTS].sort((a, b) =>
    loanTermsFor(a, reports).maturity.localeCompare(loanTermsFor(b, reports).maturity),
  )
  const shown = allMonths.filter((m) => months.includes(m))
  // The count boxes use the latest month picked, or the latest report if none is picked.
  const latest = shown[shown.length - 1] ?? allMonths[allMonths.length - 1]

  const latestDscr = rows
    .map((r) => dscrFor(r, latest, edits, reports).value)
    .filter((v): v is number => v !== undefined)
  const latestDy = rows.map((r) => debtYieldFor(r, latest, reports)).filter((v): v is number => v !== undefined)
  const dscrBelow = latestDscr.filter((v) => v < DSCR_TARGET).length
  const dyBelowLow = latestDy.filter((v) => v < DEBT_YIELD_LOW).length
  const dyBelowTarget = latestDy.filter((v) => v < DEBT_YIELD_TARGET).length
  const within12 = rows.filter((r) => monthsUntil(loanTermsFor(r, reports).maturity, today) <= 12).length
  const next = rows[0]
  const totalInvested = rows.reduce((sum, r) => sum + investedTotal(r), 0)
  const totalOriginal = rows.reduce((sum, r) => sum + originalTotal(r), 0)
  const at = monthLabel(latest)

  return (
    <div className="page">
      <div className="stats">
        <Stat label="Investments" value={String(rows.length)} />
        <Stat label="Original investment" value={usd(totalOriginal)} />
        <Stat label="Final investment" value={usd(totalInvested)} />
        <Stat
          label={`DSCR below 1.25x (${at})`}
          value={`${dscrBelow} of ${latestDscr.length}`}
          tone={dscrBelow > 0 ? 'watch' : undefined}
        />
        <Stat
          label={`Debt yield below 6.5% (${at})`}
          value={`${dyBelowLow} of ${latestDy.length}`}
          tone={dyBelowLow > 0 ? 'bad' : undefined}
        />
        <Stat
          label={`Debt yield below 9% (${at})`}
          value={`${dyBelowTarget} of ${latestDy.length}`}
          tone={dyBelowTarget > 0 ? 'watch' : undefined}
        />
        <Stat label="Loans maturing within 12 months" value={String(within12)} />
        {next && (
          <Stat label="Next maturity" value={`${monthLabel(loanTermsFor(next, reports).maturity)} · ${next.name}`} />
        )}
      </div>
      <McKennaRefresh
        onFetched={(m) =>
          setMonths((current) => [...current.filter((c) => c !== m), m].sort().slice(-3))
        }
      />
      <div className="toolbar">
        <MultiSelect
          label="Months"
          noun="months"
          options={allMonths.map((m) => ({ value: m, label: monthLabel(m) }))}
          selected={months}
          onChange={setMonths}
        />
        <span className="legend">
          <span className="flag flag-watch">●</span> DSCR below 1.25x or debt yield below 9%
          <span className="flag flag-bad">●</span> DSCR below 1.00x or debt yield below 6.5%
        </span>
      </div>
      <p className="hint">
        DSCR (debt service coverage ratio) is net operating income ÷ debt payments, trailing 12 months, from page 3 of
        each monthly investor report emailed by McKenna Capital. Rise48 has said Fannie Mae and Freddie Mac want 1.25x
        or more to refinance. Debt yield is T12 NOI ÷ loan amount (hover a cell for the numbers); lenders currently
        want about 9% or more to refinance or extend a single property, and the Nov 2026 portfolio loan was sized at
        6.5%. Refresh from Gmail reads each new month's reports for you; click a DSCR cell to correct one. Sorted by
        loan maturity, soonest first.
      </p>
      <div className="sheet-wrap">
        <table className="sheet mckenna">
          <thead>
            <tr>
              <th className="sticky-col" rowSpan={2}>Investment</th>
              <th rowSpan={2}>Original investment</th>
              <th rowSpan={2}>Final investment</th>
              <th rowSpan={2}>Loan matures</th>
              <th rowSpan={2}>Months left</th>
              <th rowSpan={2}>Fully extended</th>
              {shown.length > 0 && (
                <th colSpan={shown.length + 1} className="group-head">
                  DSCR
                </th>
              )}
              {shown.length > 0 && (
                <th colSpan={shown.length} className="group-head" title="T12 NOI ÷ loan amount">
                  Debt yield
                </th>
              )}
              <th className="notes-col" rowSpan={2}>Loan notes</th>
            </tr>
            <tr>
              {shown.map((m) => (
                <th key={`d${m}`}>{monthLabel(m)}</th>
              ))}
              {shown.length > 0 && (
                <th title={`DSCR change from ${monthLabel(shown[0])} to ${monthLabel(latest)}`}>Trend</th>
              )}
              {shown.map((m) => (
                <th key={`y${m}`}>{monthLabel(m)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Row key={r.id} investment={r} today={today} months={shown} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Row({ investment, today, months }: { investment: McKennaInvestment; today: string; months: string[] }) {
  const { data } = useRealEstate()
  const edits = data.investmentDscr ?? []
  const reports = data.investmentReports ?? []
  const values = months.map((m) => dscrFor(investment, m, edits, reports).value)
  const first = values.find((v) => v !== undefined)
  const last = [...values].reverse().find((v) => v !== undefined)
  const change = first !== undefined && last !== undefined && values.filter((v) => v !== undefined).length > 1 ? last - first : undefined
  const terms = loanTermsFor(investment, reports)
  const left = monthsUntil(terms.maturity, today)

  return (
    <tr>
      <td className="sticky-col">
        <div className="strong-text">{investment.name}</div>
        <div className="muted small-text">{investment.location}</div>
      </td>
      <AmountCell amounts={investment.original ?? investment.invested} />
      <AmountCell amounts={investment.invested} />
      <td className="num" title={terms.fromReport ? `From the ${monthLabel(terms.fromReport)} report` : undefined}>
        {monthLabel(terms.maturity)}
      </td>
      <td className={left <= 6 ? 'num negative strong-text' : left <= 12 ? 'num watch-text' : 'num'}>
        {left < 0 ? 'Past due' : left}
      </td>
      <td className="num">{terms.fullyExtended ? monthLabel(terms.fullyExtended) : '—'}</td>
      {months.map((m) => (
        <DscrCell key={m} investment={investment} month={m} />
      ))}
      {months.length > 0 && (
        <td className={change === undefined ? 'num muted' : change < 0 ? 'num negative' : 'num'}>
          {change === undefined ? '—' : `${change > 0 ? '▲' : change < 0 ? '▼' : '■'} ${Math.abs(change).toFixed(2)}`}
        </td>
      )}
      {months.map((m) => (
        <DebtYieldCell key={m} investment={investment} month={m} />
      ))}
      <td className="notes-col">
        {investment.loanNote}
        {terms.fromReport && (terms.maturity !== investment.maturity || terms.fullyExtended !== investment.fullyExtended) && (
          <div className="watch-text">
            The {monthLabel(terms.fromReport)} report shows a different maturity than this note; check the latest loan
            update email.
          </div>
        )}
      </td>
    </tr>
  )
}

function DscrCell({ investment, month }: { investment: McKennaInvestment; month: string }) {
  const { data, dispatch } = useRealEstate()
  const reports = data.investmentReports ?? []
  const reported = reportedDscr(investment, month, reports)
  const { value, edited } = dscrFor(investment, month, data.investmentDscr, reports)
  const [draft, setDraft] = useState<string | null>(null)
  const missing = MISSING_REPORTS[investment.id]?.includes(month)
  const invalid = draft !== null && parseDscr(draft) === null
  const level = value === undefined ? undefined : dscrLevel(value)

  const commit = () => {
    if (draft === null) return
    const parsed = parseDscr(draft)
    if (parsed === null) return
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
            ? `Edited here. The report said ${fmt(reported) || 'nothing'}.`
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
      {level && level !== 'ok' && <Flag level={level} title={level === 'bad' ? 'Below 1.00x' : 'Below 1.25x'} />}
    </td>
  )
}

function DebtYieldCell({ investment, month }: { investment: McKennaInvestment; month: string }) {
  const { data } = useRealEstate()
  const reports = data.investmentReports ?? []
  const value = debtYieldFor(investment, month, reports)
  const inputs = debtYieldInputsFor(investment, month, reports)
  if (value === undefined || !inputs) {
    const missing = MISSING_REPORTS[investment.id]?.includes(month)
    return <td className="num muted">{missing ? 'no report' : '—'}</td>
  }
  const level = debtYieldLevel(value)
  return (
    <td
      className={`num cell-flagged dscr-${level}`}
      title={`Debt yield: T12 NOI ${usd(inputs.noi)} ÷ loan ${usd(inputs.loan)}`}
    >
      {level !== 'ok' && <Flag level={level} title={level === 'bad' ? 'Below 6.5%' : 'Below 9%'} />}
      {value.toFixed(1)}%
    </td>
  )
}

function Flag({ level, title }: { level: 'bad' | 'watch'; title: string }) {
  return (
    <span className={`flag flag-${level}`} title={title} aria-label={title}>
      ●
    </span>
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
        <div className="muted small-text">
          Class {amounts[0]?.shareClass} {amounts[0] && usd(amounts[0].amount)}
        </div>
      )}
    </td>
  )
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'bad' | 'watch' }) {
  return (
    <div className={tone ? `stat stat-${tone}` : 'stat'}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}
