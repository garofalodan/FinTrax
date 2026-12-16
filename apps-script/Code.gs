/**
 * FinTrax McKenna fetcher: a Google Apps Script web app that runs under your own Google account.
 *
 * It does two things for the "Refresh from Gmail" button on the McKenna Investments tab:
 *   ?action=list&month=2026-11  finds the McKenna Capital "<Property> November 2026 Update" emails
 *                               and recent loan update emails (subject and key points only).
 *   ?action=pdf&id=<message id> downloads the Executive Summary PDF linked from one of those emails.
 *
 * It only reads mail from McKenna Capital and Fundamental Portal, only downloads PDFs linked from
 * those emails, and answers only requests that carry the key below. Set up in FinTrax's McKenna
 * tab: it fills in the key for you when you copy this script.
 */
const KEY = '__FINTRAX_KEY__'

const REPORT_SENDER = 'mckennacapital.com'
const LOAN_UPDATE_SENDER = 'fundamentalportal.com'
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function doGet(e) {
  const p = (e && e.parameter) || {}
  try {
    if (!KEY || KEY.indexOf('__') === 0 || p.key !== KEY) return json_({ error: 'Wrong or missing key.' })
    if (p.action === 'list') return json_(list_(p.month))
    if (p.action === 'pdf') return json_(pdf_(p.id))
    if (p.action === 'ping') return json_({ ok: true })
    return json_({ error: 'Unknown action.' })
  } catch (err) {
    return json_({ error: String((err && err.message) || err) })
  }
}

/** Run this once from the editor to approve Gmail access (Run ▶ with "authorize" selected). */
function authorize() {
  Gmail.Users.Labels.list('me')
  UrlFetchApp.fetch('https://www.google.com', { muteHttpExceptions: true })
  Logger.log('Gmail access approved. You can deploy the web app now.')
}

function list_(month) {
  if (!/^\d{4}-\d{2}$/.test(month || '')) throw new Error('month must look like 2026-11')
  const year = month.slice(0, 4)
  const name = MONTHS[Number(month.slice(5, 7)) - 1]
  const reports = search_('from:' + REPORT_SENDER + ' subject:("' + name + ' ' + year + ' Update")', 50)
    .map(function (m) {
      const subject = header_(m, 'Subject')
      const match = subject.match(new RegExp('^\\s*(.+?)\\s+' + name + '\\s+' + year + '\\s+Update\\s*$', 'i'))
      if (!match) return null
      return { id: m.id, subject: subject, property: match[1], date: date_(m), hasReportLink: !!reportLink_(m) }
    })
    .filter(Boolean)

  // Loan, refinance and extension updates sent through the investor portal since the report month began.
  const after = year + '/' + month.slice(5, 7) + '/01'
  const loanUpdates = search_('from:' + LOAN_UPDATE_SENDER + ' after:' + after + ' subject:(loan OR refinance OR extension OR maturity)', 30)
    .map(function (m) {
      const text = bodyText_(m)
      return {
        id: m.id,
        subject: header_(m, 'Subject'),
        date: date_(m),
        keyPoints: keyPoints_(text),
        video: (text.match(/https:\/\/vimeo\.com\/[\w/]+/) || [null])[0],
      }
    })
  return { month: month, reports: reports, loanUpdates: loanUpdates }
}

function pdf_(id) {
  if (!id) throw new Error('id is required')
  const m = Gmail.Users.Messages.get('me', id, { format: 'full' })
  if (header_(m, 'From').toLowerCase().indexOf(REPORT_SENDER) < 0) throw new Error('Not a McKenna Capital email.')
  const link = reportLink_(m)
  if (!link) throw new Error('No "View Executive Summary Report" link in this email.')
  const res = UrlFetchApp.fetch(link, { followRedirects: true, muteHttpExceptions: true })
  if (res.getResponseCode() !== 200) throw new Error('Report link answered HTTP ' + res.getResponseCode())
  const bytes = res.getBlob().getBytes()
  if (String.fromCharCode.apply(null, bytes.slice(0, 4).map(function (b) { return b & 0xff })) !== '%PDF') {
    throw new Error('Report link did not return a PDF (it may need a login now).')
  }
  return { id: id, subject: header_(m, 'Subject'), pdfBase64: Utilities.base64Encode(bytes) }
}

function search_(q, max) {
  const res = Gmail.Users.Messages.list('me', { q: q, maxResults: max })
  return (res.messages || []).map(function (m) {
    return Gmail.Users.Messages.get('me', m.id, { format: 'full' })
  })
}

function header_(m, name) {
  const h = (m.payload.headers || []).filter(function (x) { return x.name.toLowerCase() === name.toLowerCase() })[0]
  return h ? h.value : ''
}

function date_(m) {
  return new Date(Number(m.internalDate)).toISOString()
}

function parts_(part, mime, out) {
  if (part.mimeType === mime && part.body && part.body.data) {
    // The advanced Gmail service usually hands back body data as bytes already decoded; older
    // runtimes return a web-safe base64 string instead.
    const data = part.body.data
    const bytes = typeof data === 'string' ? Utilities.base64DecodeWebSafe(data) : data
    out.push(Utilities.newBlob(bytes).getDataAsString('UTF-8'))
  }
  ;(part.parts || []).forEach(function (p) { parts_(p, mime, out) })
  return out
}

function bodyText_(m) {
  const plain = parts_(m.payload, 'text/plain', []).join('\n')
  if (plain) return plain
  return parts_(m.payload, 'text/html', []).join('\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')
}

/** The "View Executive Summary Report" button link, from the HTML part or the plain text part. */
function reportLink_(m) {
  const html = parts_(m.payload, 'text/html', []).join('\n')
  const anchors = html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) || []
  for (let i = 0; i < anchors.length; i++) {
    if (/Executive\s+Summary/i.test(anchors[i].replace(/<[^>]+>/g, ' '))) {
      const href = anchors[i].match(/href="([^"]+)"/i)
      if (href) return href[1].replace(/&amp;/g, '&')
    }
  }
  const plain = parts_(m.payload, 'text/plain', []).join('\n')
  const t = plain.match(/Executive Summary Report\s*\((https?:\/\/[^)\s]+)\)/i)
  return t ? t[1] : null
}

/** The "Below is a summary of the key points:" section of a portal update email. */
function keyPoints_(text) {
  const start = text.search(/summary of the key points:?/i)
  let body = start >= 0 ? text.slice(start).replace(/^[^\n]*\n/, '') : text
  const end = body.search(/\n\s*\*\s*VIDEO:|\nCONFIDENTIAL:|\nThank you for your continued/i)
  if (end >= 0) body = body.slice(0, end)
  return body.replace(/\[https?:[^\]]+\]/g, '').replace(/\n(?!\n)/g, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, 4000)
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
