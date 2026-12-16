import { useState } from 'react'
import manifest from '../../../apps-script/appsscript.json?raw'
import {
  DSCR_MONTHS,
  MCKENNA_INVESTMENTS,
  defaultRefreshMonth,
  loanTermsFor,
  monthLabel,
  type McKennaInvestment,
} from '../../lib/mckennaInvestments'
import {
  isScriptUrl,
  loadFetcherSettings,
  newFetcherKey,
  pingFetcher,
  refreshMonth,
  saveFetcherSettings,
  scriptSource,
  type FetcherSettings,
  type RefreshResult,
} from '../../lib/mckennaRefresh'
import { useRealEstate } from '../../lib/realEstateStore'

const usd = (v: number) => v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** "Refresh from Gmail" button, its one-time setup, and the results of the last refresh. */
export function McKennaRefresh({ onFetched }: { onFetched: (month: string) => void }) {
  const { data, dispatch } = useRealEstate()
  const [settings, setSettings] = useState<FetcherSettings | null>(loadFetcherSettings)
  const [setupOpen, setSetupOpen] = useState(false)
  const [month, setMonth] = useState(() => defaultRefreshMonth(data.investmentReports))
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<RefreshResult | null>(null)

  // Months already typed into lib/mckennaInvestments.ts are a test: read the reports and compare, but save nothing.
  const isTest = month <= DSCR_MONTHS[DSCR_MONTHS.length - 1]

  const run = async () => {
    if (!settings) {
      setSetupOpen(true)
      return
    }
    setError(null)
    setResult(null)
    setBusy('Starting…')
    try {
      const res = await refreshMonth(settings, month, setBusy)
      if (res.reports.length > 0 && !isTest) {
        dispatch({ type: 'saveInvestmentReports', reports: res.reports })
        onFetched(month)
      }
      setResult(res)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <div className="refresh-bar">
        <button type="button" onClick={run} disabled={busy !== null}>
          {busy ? 'Reading reports…' : isTest ? `Test with ${monthLabel(month)} reports` : 'Refresh from Gmail'}
        </button>
        <label className="inline small-text">
          Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
        <button type="button" className="link small-text" onClick={() => setSetupOpen((o) => !o)}>
          {settings ? 'Gmail connection' : 'Set up Gmail connection'}
        </button>
        {isTest && !busy && (
          <span className="muted">Test only: compares with the figures already on the tab and saves nothing.</span>
        )}
        {busy && <span className="muted">{busy}</span>}
        {error && <span className="error small-text">{error}</span>}
      </div>
      {setupOpen && (
        <Setup
          settings={settings}
          onSave={(s) => {
            setSettings(s)
            saveFetcherSettings(s)
            if (s) setSetupOpen(false)
          }}
        />
      )}
      {result && (
        <Results
          result={result}
          test={isTest && result.month === month}
          previous={(id) => loanTermsFor(MCKENNA_INVESTMENTS.find((i) => i.id === id)!, (data.investmentReports ?? []).filter((r) => r.month < result.month))}
          onClose={() => setResult(null)}
        />
      )}
    </>
  )
}

/** For a test month: does what the reader got match what was typed in from the report by hand? */
function compare(investment: McKennaInvestment | undefined, month: string, report: RefreshResult['reports'][number] | undefined) {
  if (!investment || !report) return null
  const typed = investment.debtYieldInputs[month]
  const checks: [string, number | undefined, number | undefined, (v: number) => string][] = [
    ['DSCR', report.dscr, investment.reported[month], (v) => `${v.toFixed(2)}x`],
    ['loan', report.loan, typed?.loan, usd],
    ['NOI', report.noi, typed?.noi, usd],
  ]
  const diffs: string[] = []
  let compared = 0
  for (const [name, got, want, f] of checks) {
    if (want === undefined) continue
    compared++
    if (got === undefined || Math.abs(got - want) > 0.005) diffs.push(`${name} ${got === undefined ? 'unread' : f(got)} vs ${f(want)} on the tab`)
  }
  return { compared, diffs }
}

function Results({
  result,
  test,
  previous,
  onClose,
}: {
  result: RefreshResult
  test: boolean
  previous: (investmentId: string) => { maturity: string; fullyExtended?: string }
  onClose: () => void
}) {
  const read = result.rows.filter((r) => r.report)
  const missing = result.rows.filter((r) => r.status === 'no-email')
  const label = monthLabel(result.month)
  const comparisons = new Map(result.rows.map((r) => [r, test ? compare(r.investment, result.month, r.report) : null]))
  const matches = [...comparisons.values()].filter((c) => c && c.compared > 0 && c.diffs.length === 0).length
  return (
    <div className="card refresh-results">
      <div className="section-head">
        <div>
          <strong>
            {read.length === 0
              ? `No ${label} reports in Gmail yet.`
              : test
                ? `Test: read ${label} reports for ${read.length} of ${MCKENNA_INVESTMENTS.length} investments, ${matches} of them match the tab exactly. Nothing was saved.`
                : `Saved ${label} figures for ${read.length} of ${MCKENNA_INVESTMENTS.length} investments.`}
          </strong>
          {read.length === 0 && (
            <div className="muted">
              Reports usually arrive about five weeks after the month ends (October's came on December 3).
            </div>
          )}
        </div>
        <button type="button" className="secondary small" onClick={onClose}>
          Close
        </button>
      </div>
      {result.rows.some((r) => r.status !== 'no-email') && (
        <table className="sheet refresh-table">
          <thead>
            <tr>
              <th>Investment</th>
              <th>DSCR</th>
              <th>Loan amount</th>
              <th>T12 NOI</th>
              <th>Debt yield</th>
              <th>Loan matures</th>
              <th>Fully extended</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            {result.rows
              .filter((r) => r.status !== 'no-email')
              .map((r) => {
                const rep = r.report
                const before = r.investment && !test ? previous(r.investment.id) : undefined
                const cmp = comparisons.get(r)
                const matChanged = rep?.maturity && before && rep.maturity !== before.maturity
                const extChanged = rep?.fullyExtended && before && rep.fullyExtended !== before.fullyExtended
                return (
                  <tr key={r.property}>
                    <td>{r.investment?.name ?? r.property}</td>
                    <td className="num">{rep?.dscr !== undefined ? `${rep.dscr.toFixed(2)}x` : '—'}</td>
                    <td className="num">{rep?.loan !== undefined ? usd(rep.loan) : '—'}</td>
                    <td className="num">{rep?.noi !== undefined ? usd(rep.noi) : '—'}</td>
                    <td className="num">
                      {rep?.noi !== undefined && rep.loan ? `${((rep.noi / rep.loan) * 100).toFixed(1)}%` : '—'}
                    </td>
                    <td className={matChanged ? 'num watch-text strong-text' : 'num'}>
                      {rep?.maturity ? monthLabel(rep.maturity) : '—'}
                      {matChanged && <div className="small-text">was {monthLabel(before.maturity)}</div>}
                    </td>
                    <td className={extChanged ? 'num watch-text strong-text' : 'num'}>
                      {rep?.fullyExtended ? monthLabel(rep.fullyExtended) : '—'}
                      {extChanged && (
                        <div className="small-text">
                          was {before.fullyExtended ? monthLabel(before.fullyExtended) : 'none'}
                        </div>
                      )}
                    </td>
                    <td className={r.status === 'ok' && (!cmp || cmp.diffs.length === 0) ? 'muted' : 'error small-text'}>
                      {cmp && cmp.compared > 0 && (
                        <div>{cmp.diffs.length === 0 ? '✓ Matches the tab' : `Differs: ${cmp.diffs.join('; ')}`}</div>
                      )}
                      {r.status === 'ok'
                        ? 'Read from the report'
                        : r.status === 'partial'
                          ? `Could not read: ${r.problems.join(', ')}. Type it in on the table if needed.`
                          : `Not saved: ${r.problems.join(', ')}`}
                    </td>
                  </tr>
                )
              })}
          </tbody>
        </table>
      )}
      {read.length > 0 && missing.length > 0 && (
        <p className="muted">No {label} email yet for {missing.map((r) => r.property).join(', ')}.</p>
      )}
      {result.loanUpdates.length > 0 && (
        <div className="loan-updates">
          <div className="strong-text">Loan and refinance updates since {label}</div>
          <p className="muted">
            Read these for anything that changes a loan note. The maturity columns above already come from the reports.
          </p>
          {result.loanUpdates.map((u) => (
            <details key={u.id}>
              <summary>
                {u.subject} <span className="muted">· {new Date(u.date).toLocaleDateString()}</span>
              </summary>
              <div className="key-points">{u.keyPoints || 'No written summary in this email.'}</div>
              {u.video && (
                <a href={u.video} target="_blank" rel="noreferrer">
                  Watch the video
                </a>
              )}
            </details>
          ))}
        </div>
      )}
    </div>
  )
}

function Setup({ settings, onSave }: { settings: FetcherSettings | null; onSave: (s: FetcherSettings | null) => void }) {
  const [key] = useState(() => settings?.key ?? newFetcherKey())
  const [url, setUrl] = useState(settings?.url ?? '')
  const [status, setStatus] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  const copy = async (what: string, text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(what)
  }

  const test = async () => {
    const s = { url: url.trim(), key }
    setStatus('Testing…')
    try {
      await pingFetcher(s)
      setStatus(null)
      onSave(s)
    } catch (e) {
      setStatus((e as Error).message)
    }
  }

  return (
    <div className="card setup">
      <div className="strong-text">Connect FinTrax to Gmail (one time, about 5 minutes)</div>
      <p className="muted">
        A small script runs under your own Google account. It reads only McKenna Capital and Fundamental Portal emails
        and downloads the report PDFs they link to. It answers only FinTrax, using a private key made for this browser.
        No Claude API key is needed.
      </p>
      <ol className="setup-steps">
        <li>
          Open{' '}
          <a href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer">
            script.google.com → New project
          </a>{' '}
          (signed in as the Gmail account that gets the McKenna emails). Name it "FinTrax McKenna".
        </li>
        <li>
          Delete what is in <code>Code.gs</code> and paste the script:{' '}
          <button type="button" className="secondary small" onClick={() => copy('script', scriptSource(key))}>
            {copied === 'script' ? 'Copied' : 'Copy script'}
          </button>
        </li>
        <li>
          Click ⚙ Project Settings, tick "Show appsscript.json manifest file in editor", go back to the editor, open{' '}
          <code>appsscript.json</code>, and replace its contents:{' '}
          <button type="button" className="secondary small" onClick={() => copy('manifest', manifest)}>
            {copied === 'manifest' ? 'Copied' : 'Copy manifest'}
          </button>
          <div className="muted">This limits the script to reading Gmail, and turns on the Gmail service it uses.</div>
        </li>
        <li>
          Save (Ctrl/⌘+S). In the function menu pick <code>authorize</code> and click Run. Approve the access. Google
          will say it hasn't verified the app because it's your own script: click Advanced, then Go to FinTrax McKenna.
        </li>
        <li>
          Click Deploy → New deployment → ⚙ → Web app. Execute as: Me. Who has access: Anyone. Click Deploy and copy the
          Web app URL.
        </li>
        <li>
          Paste the URL here:{' '}
          <input
            className="url-input"
            value={url}
            placeholder="https://script.google.com/macros/s/…/exec"
            onChange={(e) => setUrl(e.target.value)}
          />{' '}
          <button type="button" className="small" disabled={!isScriptUrl(url)} onClick={test}>
            Test and save
          </button>
          {status && <div className={status === 'Testing…' ? 'muted' : 'error small-text'}>{status}</div>}
        </li>
      </ol>
      {settings && (
        <button type="button" className="danger small" onClick={() => onSave(null)}>
          Disconnect this browser
        </button>
      )}
    </div>
  )
}
