# FinTrax

A family financial tracker. It has two sections so far, picked from the header:

- **Real Estate**: the rental properties, with a monthly cash flow sheet, a ledger, a balance sheet, ROI and loan amortization.
- **McKenna Investments**: the passive investments with McKenna Capital / Rise48, with DSCR, debt yield and loan maturities, and a button that pulls the latest monthly reports from Gmail.

Accounts, Spending and Retirement are shown in the header but not built yet.

## Open the app

**https://garofalodan.github.io/FinTrax/**

The site updates by itself a minute or two after changes land on `main`.

## Real Estate

Pick one or more properties and years at the top. Every tab follows that selection.

- **Cash Flow**: a spreadsheet-style sheet with one column per month, per property or combined. Rows are income, operating expenses, NOI, mortgage payments and net cash flow, with summary totals above. Amounts are shown in whole dollars. The sheet is read-only, because its numbers are totals of the ledger. Click ▸ next to a category, or **Show all**, to see the ledger lines behind it.
- **Ledger**: every income and expense line, by property and month. This is the source of truth, and the place to add or fix numbers.
- **Balance Sheet**: purchase price, then market value, loan balance and equity for each year.
- **ROI**: return on investment by property and year.
- **Amortization**: each property's loans, with the payment-by-payment schedule or a yearly view. The **Payoff Return** column shows the yearly return you would get by paying the loan off at that point: monthly principal and interest × 12 ÷ the balance left. The **Payoff return today** card shows the current value.

**Manage properties** adds or edits properties. **Restore / import** loads a FinTrax backup (replaces everything) or a loans file (adds loan schedules).

## McKenna Investments

One row per McKenna Capital / Rise48 investment that sends monthly investor reports, sorted by loan maturity, soonest first.

- **Original investment** and **Final investment**, with the Class A / Class B split.
- **Loan matures**, **Months left** and **Fully extended** date.
- **DSCR** (trailing 12 months) and **Debt yield** (T12 NOI ÷ loan amount), each in its own column group. The **Months** dropdown picks which report months show. It starts with the latest two.
- **Loan notes** on the far right, for refinance and extension details.

Cells are flagged so problems stand out:

| | Amber | Red |
| --- | --- | --- |
| DSCR | below 1.25x | below 1.00x |
| Debt yield | below 9% | below 6.5% |

The boxes at the top show the original and final totals invested, how many investments are below each threshold in the latest selected month, how many loans mature within 12 months, and the next maturity.

You can type over a DSCR cell (`1.18`, `1.18x` or `118%`). Clearing the cell goes back to the reported number.

### Refresh from Gmail

The **Refresh from Gmail** button reads a month's McKenna report emails and fills in DSCR, debt yield and loan maturities for that month. Pick the month in the **Month** box next to the button. It also lists recent loan, refinance and extension update emails with their key points.

How it works: each month McKenna sends a "&lt;Property&gt; &lt;Month&gt; &lt;Year&gt; Update" email with a link to the report PDF. A small Google Apps Script runs under your own Google account, finds those emails, and downloads the linked PDFs. FinTrax then reads the figures out of each PDF in your browser. If it can't read a figure, it says so instead of guessing. Fetched figures are saved with the rest of your data and included in backups. A DSCR you typed yourself still wins.

**Test mode.** If the Month box is set to a month that is already on the tab (for example October 2026), the button changes to **Test with &lt;month&gt; reports**. It does the full Gmail fetch and PDF read, compares the results with the figures already on the tab, and marks each investment as matching or not. It saves nothing. Use it to check that the connection works before a new month's reports arrive.

#### One-time setup (about 5 minutes)

Click **Set up Gmail connection** next to the button. The app shows these steps, with copy buttons:

1. Open [script.google.com](https://script.google.com/home/projects/create) and create a new project, signed in as the Gmail account that receives the McKenna emails. Name it "FinTrax McKenna".
2. Replace everything in `Code.gs` with the script from **Copy script**. The copied script already contains your secret key.
3. Click ⚙ **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, then open `appsscript.json` and replace it with **Copy manifest**. This limits the script to reading Gmail.
4. Save. In the function menu pick `authorize` and click **Run**, then approve access. Google will warn that the app isn't verified, because it is your own script: click **Advanced**, then **Go to FinTrax McKenna**.
5. Click **Deploy → New deployment → ⚙ → Web app**. Set **Execute as: Me** and **Who has access: Anyone**. Click **Deploy** and copy the Web app URL.
6. Paste the URL into FinTrax and click **Test and save**.

The script source is also in [`apps-script/`](apps-script/) in this repository.

#### Privacy and security

- **Read-only Gmail access.** The script asks only for `gmail.readonly`. It cannot send, delete or change email. It only looks at mail from mckennacapital.com and fundamentalportal.com, and only downloads PDFs linked from McKenna report emails.
- **Protected by a secret key.** "Who has access: Anyone" lets FinTrax call the script without a Google sign-in, but the script answers only requests that carry the random key FinTrax made for your browser. Without the key it returns "Wrong or missing key."
- **Stays in your browser.** The script's address and key are saved only in this browser. No Claude or other API key is used. **Disconnect this browser** in the setup panel forgets them.
- **Revoking access.** To cut the script off completely, remove "FinTrax McKenna" at [myaccount.google.com/permissions](https://myaccount.google.com/permissions). You can also archive the deployment or delete the project at script.google.com.

## Where data is saved

Everything is saved in your web browser (localStorage) on the computer you use. Use **Download backup** to save a copy as a file, and **Restore / import** to load it back (or onto another computer). Backups include the ledger, loans, McKenna DSCR edits and fetched McKenna reports. The Gmail connection is not in backups, so set it up again on a new computer. A shared online database (Supabase) is planned so the web and phone versions see the same data.

## Run it on your computer (optional, for development)

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install     # once, downloads the libraries
npm run dev     # starts the app at http://localhost:5173
```

Other commands: `npm test` (checks the math and the report reader), `npm run build` (makes a production copy in `dist/`), `npm run lint`.

## How the code is organized

| Path | What it is |
| --- | --- |
| `src/types/realEstate.ts` | The data model: properties, ledger entries, balance snapshots, loans, McKenna DSCR edits and fetched reports |
| `src/lib/cashflow.ts` | Line items (rent, repairs, mortgage...) and the totals math (NOI, net cash flow) |
| `src/lib/realEstateStore.ts` | All changes to the data go through here. The ledger is the source of truth; Cash Flow, ROI and summaries are totals of ledger entries. Older backups (monthly totals) are converted to ledger entries automatically. |
| `src/lib/amortization.ts` | Fixed-rate mortgage math: payment, payment-by-payment schedule, balance on a date, yearly totals, payoff return |
| `src/lib/roi.ts` | ROI math |
| `src/lib/mckennaInvestments.ts` | McKenna investment list, invested amounts, reported DSCR, debt yield and maturities, threshold flags |
| `src/lib/mckennaReport.ts`, `src/lib/pdfText.ts` | Reads the Rise48 report PDF (loan amount, maturities, T12 DSCR, T12 NOI) |
| `src/lib/mckennaRefresh.ts` | Talks to the Apps Script, makes the secret key, runs a month's refresh |
| `src/features/realEstate/` | Real Estate screens: Cash Flow, Ledger, Balance Sheet, ROI, Amortization, Manage properties |
| `src/features/mckenna/` | McKenna Investments screen and the Refresh from Gmail panel |
| `apps-script/` | The Google Apps Script (`Code.gs`) and its manifest, which the app copies for you during setup |
