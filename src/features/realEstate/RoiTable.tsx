import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import { roiFor, type RoiResult } from '../../lib/roi'
import type { Property } from '../../types/realEstate'

interface Props {
  properties: Property[]
  years: number[]
}

const pct = (v: number | undefined) => (v === undefined ? '—' : `${(v * 100).toFixed(1)}%`)
const usd = (v: number | undefined) => (v === undefined ? '—' : formatMoney(v))
const cls = (v: number | undefined) => (v !== undefined && v < 0 ? 'num negative' : 'num')

const COLUMNS: { label: string; title: string; render: (r: RoiResult) => string; value: (r: RoiResult) => number | undefined }[] = [
  { label: 'Cash invested', title: 'From Property details', render: (r) => usd(r.cashInvested), value: (r) => r.cashInvested },
  { label: 'NOI', title: 'Income minus operating expenses', render: (r) => usd(r.noi), value: (r) => r.noi },
  { label: 'Net cash flow', title: 'NOI minus mortgage payments', render: (r) => usd(r.netCashFlow), value: (r) => r.netCashFlow },
  { label: 'Cash-on-cash', title: 'Yearly net cash flow ÷ cash invested', render: (r) => pct(r.cashOnCash), value: (r) => r.cashOnCash },
  { label: 'Cap rate', title: 'Yearly NOI ÷ market value (or purchase price)', render: (r) => pct(r.capRate), value: (r) => r.capRate },
  { label: 'Principal paid', title: 'Mortgage principal paid down', render: (r) => usd(r.principalPaid), value: (r) => r.principalPaid },
  { label: 'Appreciation', title: 'Change in market value (Balance Sheet tab). Counted only where entered.', render: (r) => usd(r.appreciation), value: (r) => r.appreciation },
  { label: 'Total return', title: 'Net cash flow + principal paid + appreciation', render: (r) => usd(r.totalReturn), value: (r) => r.totalReturn },
  { label: 'Total ROI', title: 'Total return ÷ cash invested', render: (r) => pct(r.totalRoi), value: (r) => r.totalRoi },
  { label: 'Equity', title: 'Market value minus loan balance at the end of the period (properties with values entered)', render: (r) => usd(r.equity), value: (r) => r.equity },
]

export function RoiTable({ properties, years }: Props) {
  const { data } = useRealEstate()
  const sorted = [...years].sort((a, b) => a - b)
  const period = sorted.length === 1 ? String(sorted[0]) : `${sorted.length} years (${sorted.join(', ')})`
  const rows = properties.map((p) => ({ property: p, roi: roiFor(data, [p], sorted) }))
  const combined = roiFor(data, properties, sorted)

  return (
    <>
      <p className="hint">
        Returns for {period}. Cash-on-cash and cap rate are per year. Add <strong>cash invested</strong> and{' '}
        <strong>purchase price</strong> under Manage properties, and year-end values on the Balance Sheet tab, to fill
        in the blanks (—). Hover a column name to see how it is calculated.
      </p>
      <div className="sheet-wrap">
        <table className="sheet roi">
          <thead>
            <tr>
              <th className="sticky-col">Property</th>
              {COLUMNS.map((c) => (
                <th key={c.label} title={c.title}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ property, roi }) => (
              <tr key={property.id}>
                <td className="sticky-col">{property.name}</td>
                {COLUMNS.map((c) => (
                  <td key={c.label} className={cls(c.value(roi))}>
                    {c.render(roi)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {rows.length > 1 && (
            <tfoot>
              <tr className="total-row strong">
                <td className="sticky-col">All selected</td>
                {COLUMNS.map((c) => (
                  <td key={c.label} className={cls(c.value(combined))}>
                    {c.render(combined)}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </>
  )
}
