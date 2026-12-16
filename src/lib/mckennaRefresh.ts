import scriptTemplate from '../../apps-script/Code.gs?raw'
import type { InvestmentReport } from '../types/realEstate'
import { MCKENNA_INVESTMENTS, type McKennaInvestment } from './mckennaInvestments'
import { normalizeName, parseReport } from './mckennaReport'
import { base64ToBytes, pdfTextItems } from './pdfText'

/**
 * The "Refresh from Gmail" button. It talks to a small Google Apps Script web app that Dan deploys
 * under his own Google account (apps-script/Code.gs): the script searches Gmail and downloads the
 * report PDFs, and this file reads the numbers out of them in the browser. No Claude API is used.
 *
 * The script's address and key are kept in this browser only (not in backups), since together
 * they let someone read the McKenna report emails.
 */

const SETTINGS_KEY = 'fintrax.mckennaFetcher.v1'

export interface FetcherSettings {
  url: string
  key: string
}

export function loadFetcherSettings(): FetcherSettings | null {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    const s = raw ? (JSON.parse(raw) as FetcherSettings) : null
    return s?.url && s.key ? s : null
  } catch {
    return null
  }
}

export function saveFetcherSettings(settings: FetcherSettings | null) {
  if (settings) localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
  else localStorage.removeItem(SETTINGS_KEY)
}

/** A random key for the script, so only FinTrax can call it. */
export function newFetcherKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** The Apps Script code with the key filled in, ready to paste into script.google.com. */
export const scriptSource = (key: string) => scriptTemplate.replace('__FINTRAX_KEY__', key)

/** Apps Script web app addresses look like https://script.google.com/macros/s/<id>/exec */
export const isScriptUrl = (url: string) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim())

interface ListResponse {
  month: string
  reports: { id: string; subject: string; property: string; date: string; hasReportLink: boolean }[]
  loanUpdates: LoanUpdate[]
}

export interface LoanUpdate {
  id: string
  subject: string
  date: string
  keyPoints: string
  video: string | null
}

export interface RefreshRow {
  investment?: McKennaInvestment
  /** Property name as written in the email subject. */
  property: string
  status: 'ok' | 'partial' | 'failed' | 'no-email'
  /** What could not be read, or why it failed. */
  problems: string[]
  report?: InvestmentReport
}

export interface RefreshResult {
  month: string
  rows: RefreshRow[]
  reports: InvestmentReport[]
  loanUpdates: LoanUpdate[]
}

async function call<T>(settings: FetcherSettings, params: Record<string, string>): Promise<T> {
  const query = new URLSearchParams({ ...params, key: settings.key })
  let res: Response
  try {
    res = await fetch(`${settings.url.trim()}?${query}`)
  } catch {
    throw new Error(
      'Could not reach the Google Apps Script. Check that it is deployed as a web app with access set to "Anyone".',
    )
  }
  const text = await res.text()
  let body: T & { error?: string }
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error('The Google Apps Script did not answer with data. Check its address and that the deployment is current.')
  }
  if (body.error) throw new Error(body.error)
  return body
}

export const pingFetcher = (settings: FetcherSettings) => call<{ ok: boolean }>(settings, { action: 'ping' })

const byName = new Map(MCKENNA_INVESTMENTS.map((i) => [normalizeName(i.name), i]))

/** Fetches and reads every McKenna report email for `month` (YYYY-MM). */
export async function refreshMonth(
  settings: FetcherSettings,
  month: string,
  onProgress: (message: string) => void = () => {},
): Promise<RefreshResult> {
  onProgress('Searching Gmail…')
  const list = await call<ListResponse>(settings, { action: 'list', month })
  const rows: RefreshRow[] = []
  const reports: InvestmentReport[] = []
  const seen = new Set<string>()

  // Newest email first, so a resent report wins over the original.
  const emails = [...list.reports].sort((a, b) => b.date.localeCompare(a.date))
  for (const [n, email] of emails.entries()) {
    const investment = byName.get(normalizeName(email.property))
    if (investment && seen.has(investment.id)) continue
    if (investment) seen.add(investment.id)
    onProgress(`Reading ${email.property} (${n + 1} of ${emails.length})…`)
    if (!investment) {
      rows.push({ property: email.property, status: 'failed', problems: ['not one of your McKenna investments'] })
      continue
    }
    if (!email.hasReportLink) {
      rows.push({ investment, property: email.property, status: 'failed', problems: ['the email has no report link'] })
      continue
    }
    try {
      const { pdfBase64 } = await call<{ pdfBase64: string }>(settings, { action: 'pdf', id: email.id })
      const parsed = parseReport(await pdfTextItems(base64ToBytes(pdfBase64)), month)
      const report: InvestmentReport = {
        investmentId: investment.id,
        month,
        dscr: parsed.dscr,
        loan: parsed.loan,
        noi: parsed.noi,
        maturity: parsed.maturity,
        fullyExtended: parsed.fullyExtended,
        source: email.subject,
        fetchedAt: new Date().toISOString(),
      }
      const anything = [report.dscr, report.loan, report.noi, report.maturity].some((v) => v !== undefined)
      if (anything) reports.push(report)
      rows.push({
        investment,
        property: email.property,
        status: !anything ? 'failed' : parsed.problems.length ? 'partial' : 'ok',
        problems: parsed.problems,
        report: anything ? report : undefined,
      })
    } catch (e) {
      rows.push({ investment, property: email.property, status: 'failed', problems: [(e as Error).message] })
    }
  }

  for (const investment of MCKENNA_INVESTMENTS) {
    if (!seen.has(investment.id)) {
      rows.push({ investment, property: investment.name, status: 'no-email', problems: [] })
    }
  }
  return { month, rows, reports, loanUpdates: list.loanUpdates }
}
