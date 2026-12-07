import { useState } from 'react'
import { combineAmounts, totalsFor } from '../../lib/cashflow'
import { formatMoney } from '../../lib/format'
import { useRealEstate } from '../../lib/realEstateStore'
import type { Property } from '../../types/realEstate'
import { CashFlowSheet } from './CashFlowSheet'
import { PropertyForm } from './PropertyForm'

interface Props {
  property: Property
  year: number
  onBack: () => void
}

type Tab = 'cashflow' | 'balance' | 'details'

export function PropertyDetail({ property, year, onBack }: Props) {
  const { data, dispatch } = useRealEstate()
  const [tab, setTab] = useState<Tab>('cashflow')

  const months = data.cashFlows.filter((c) => c.propertyId === property.id && c.month.startsWith(`${year}-`))
  const totals = totalsFor(combineAmounts(months))
  const cashOnCash = property.cashInvested ? totals.netCashFlow / property.cashInvested : undefined

  return (
    <section>
      <button className="link back" onClick={onBack}>
        ← All properties
      </button>
      <div className="section-head">
        <div>
          <h2>{property.name}</h2>
          {property.address && <div className="muted">{property.address}</div>}
        </div>
      </div>

      <div className="stats">
        <Stat label={`${year} income`} value={totals.income} />
        <Stat label={`${year} operating expenses`} value={totals.operatingExpenses} />
        <Stat label={`${year} NOI`} value={totals.noi} />
        <Stat label={`${year} net cash flow`} value={totals.netCashFlow} />
        {cashOnCash !== undefined && (
          <div className="stat">
            <div className="stat-label">{year} cash-on-cash</div>
            <div className={cashOnCash < 0 ? 'stat-value negative' : 'stat-value'}>
              {(cashOnCash * 100).toFixed(1)}%
            </div>
          </div>
        )}
      </div>

      <div className="tabs" role="tablist">
        <TabButton current={tab} value="cashflow" onSelect={setTab}>
          Monthly cash flow
        </TabButton>
        <TabButton current={tab} value="balance" onSelect={setTab}>
          Balance sheet
        </TabButton>
        <TabButton current={tab} value="details" onSelect={setTab}>
          Property details
        </TabButton>
      </div>

      {tab === 'cashflow' && (
        <>
          <p className="hint">
            Click a cell and type an amount. Enter or the arrow keys move down; Tab moves right. Totals update as you
            type.
          </p>
          <CashFlowSheet property={property} year={year} />
        </>
      )}

      {tab === 'balance' && (
        <div className="card empty">
          <p>
            Coming next: market value, loan balance, equity and ROI over time. The data model already has room for
            these.
          </p>
        </div>
      )}

      {tab === 'details' && (
        <>
          <PropertyForm
            key={property.id}
            initial={property}
            submitLabel="Save changes"
            onCancel={() => setTab('cashflow')}
            onSubmit={(changes) => {
              dispatch({ type: 'updateProperty', id: property.id, changes })
              setTab('cashflow')
            }}
          />
          <div className="danger-zone">
            <button
              className="danger"
              onClick={() => {
                if (window.confirm(`Delete ${property.name} and all of its monthly data?`)) {
                  dispatch({ type: 'deleteProperty', id: property.id })
                  onBack()
                }
              }}
            >
              Delete property
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={value < 0 ? 'stat-value negative' : 'stat-value'}>{formatMoney(value)}</div>
    </div>
  )
}

function TabButton({
  current,
  value,
  onSelect,
  children,
}: {
  current: Tab
  value: Tab
  onSelect: (t: Tab) => void
  children: string
}) {
  return (
    <button
      role="tab"
      aria-selected={current === value}
      className={current === value ? 'tab active' : 'tab'}
      onClick={() => onSelect(value)}
    >
      {children}
    </button>
  )
}
