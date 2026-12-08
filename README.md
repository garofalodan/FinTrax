# FinTrax

A family financial tracker. The first section built is **Real Estate**: a list of properties and, for each one, a spreadsheet-style monthly cash flow sheet.

## Open the app

**https://garofalodan.github.io/FinTrax/**

The site updates by itself a minute or two after changes land on `main`.

## Run it on your computer (optional, for development)

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install     # once, downloads the libraries
npm run dev     # starts the app at http://localhost:5173
```

Other commands: `npm test` (checks the math), `npm run build` (makes a production copy in `dist/`), `npm run lint`.

## Where data is saved

For now, everything is saved in your web browser (localStorage) on the computer you use. Use **Download backup** to save a copy as a file, and **Restore backup** to load it back (or onto another computer). A shared online database (Supabase) is planned so the web and phone versions see the same data.

## How the code is organized

| Path | What it is |
| --- | --- |
| `src/types/realEstate.ts` | The data model: properties, ledger entries, balance snapshots |
| `src/lib/cashflow.ts` | Line items (rent, repairs, mortgage...) and the totals math (NOI, net cash flow) |
| `src/lib/realEstateStore.ts` | All changes to the data go through here. The ledger is the source of truth; Cash Flow, ROI and summaries are totals of ledger entries. Older backups (monthly totals) are converted to ledger entries automatically. |
| `src/lib/amortization.ts` | Fixed-rate mortgage math: payment, payment-by-payment schedule, balance on a date, yearly totals |
| `src/features/realEstate/` | The screens: Cash Flow, Ledger, Balance Sheet, ROI, Amortization, Manage properties |
