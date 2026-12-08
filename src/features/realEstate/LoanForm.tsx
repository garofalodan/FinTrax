import { useState, type FormEvent } from 'react'
import { monthlyPayment } from '../../lib/amortization'
import { formatMoney, parseMoney } from '../../lib/format'
import { PROPERTY_TYPES } from '../../lib/propertyTypes'
import type { LoanInput } from '../../lib/realEstateStore'
import type { Loan, Property, PropertyType } from '../../types/realEstate'

export type LoanFormResult =
  | { kind: 'existing'; loan: LoanInput }
  | { kind: 'newProperty'; property: Omit<Property, 'id' | 'createdAt'>; loan: Omit<LoanInput, 'propertyId'> }

interface Props {
  /** 'newProperty' also asks for the property's name and details. */
  mode: 'existing' | 'newProperty'
  propertyId?: string
  initial?: Loan
  onSubmit: (result: LoanFormResult) => void
  onCancel: () => void
}

const text = (n: number | undefined) => (n === undefined ? '' : String(n))

/** Add or edit a fixed-rate loan; optionally create its property at the same time. */
export function LoanForm({ mode, propertyId, initial, onSubmit, onCancel }: Props) {
  const [propertyName, setPropertyName] = useState('')
  const [address, setAddress] = useState('')
  const [type, setType] = useState<PropertyType>('single-family')
  const [units, setUnits] = useState('1')

  const [name, setName] = useState(initial?.name ?? 'First mortgage')
  const [lender, setLender] = useState(initial?.lender ?? '')
  const [amount, setAmount] = useState(text(initial?.originalPrincipal))
  const [rate, setRate] = useState(initial ? String(Math.round(initial.annualRate * 1e6) / 1e4) : '')
  const [years, setYears] = useState(initial ? String(initial.termMonths / 12) : '30')
  const [firstPayment, setFirstPayment] = useState(initial?.firstPaymentDate ?? '')
  const [escrow, setEscrow] = useState(text(initial?.monthlyEscrow))
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')

  const principal = parseMoney(amount)
  const ratePct = Number(rate)
  const termMonths = Math.round(Number(years) * 12)
  const escrowValue = parseMoney(escrow) ?? 0
  const preview =
    principal && principal > 0 && rate !== '' && ratePct >= 0 && termMonths > 0
      ? monthlyPayment(principal, ratePct / 100, termMonths)
      : undefined

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (mode === 'newProperty' && !propertyName.trim()) return setError('Give the property a name.')
    if (!principal || principal <= 0) return setError('Enter the original loan amount.')
    if (rate === '' || !(ratePct >= 0) || ratePct > 30) return setError('Enter the interest rate as a percent, e.g. 6.5')
    if (!(termMonths > 0) || termMonths > 600) return setError('Enter the term in years, e.g. 30')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(firstPayment)) return setError('Pick the date of the first payment.')
    if (escrowValue === null || escrowValue < 0) return setError('Check the escrow amount.')
    const loan = {
      name: name.trim() || 'Mortgage',
      lender: lender.trim() || undefined,
      originalPrincipal: principal,
      annualRate: Math.round(ratePct * 1e4) / 1e6,
      termMonths,
      firstPaymentDate: firstPayment,
      monthlyEscrow: escrowValue,
      notes: notes.trim() || undefined,
    }
    if (mode === 'newProperty')
      onSubmit({
        kind: 'newProperty',
        property: {
          name: propertyName.trim(),
          address: address.trim(),
          type,
          units: Math.max(1, Math.floor(Number(units) || 1)),
        },
        loan,
      })
    else onSubmit({ kind: 'existing', loan: { ...loan, propertyId: propertyId! } })
  }

  return (
    <form className="card property-form" onSubmit={submit}>
      {mode === 'newProperty' && (
        <>
          <h3 className="form-title">New property</h3>
          <div className="form-grid">
            <label>
              Name / nickname*
              <input value={propertyName} onChange={(e) => setPropertyName(e.target.value)} autoFocus />
            </label>
            <label className="span-2">
              Address
              <input value={address} onChange={(e) => setAddress(e.target.value)} />
            </label>
            <label>
              Type
              <select value={type} onChange={(e) => setType(e.target.value as PropertyType)}>
                {PROPERTY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Units
              <input type="number" min={1} value={units} onChange={(e) => setUnits(e.target.value)} />
            </label>
          </div>
        </>
      )}
      <h3 className="form-title">{initial ? 'Edit loan' : 'Loan'}</h3>
      <div className="form-grid">
        <label>
          Loan name
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={mode === 'existing'} />
        </label>
        <label>
          Lender
          <input value={lender} onChange={(e) => setLender(e.target.value)} placeholder="Optional" />
        </label>
        <label>
          Original loan amount*
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="$" />
        </label>
        <label>
          Interest rate (%)*
          <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="e.g. 6.625" />
        </label>
        <label>
          Term (years)*
          <input inputMode="decimal" value={years} onChange={(e) => setYears(e.target.value)} />
        </label>
        <label>
          First payment date*
          <input type="date" value={firstPayment} onChange={(e) => setFirstPayment(e.target.value)} />
        </label>
        <label>
          Monthly escrow
          <input
            inputMode="decimal"
            value={escrow}
            onChange={(e) => setEscrow(e.target.value)}
            placeholder="Taxes + insurance, if any"
          />
        </label>
        <label className="span-2">
          Notes
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      <p className="muted preview">
        {preview !== undefined
          ? `Monthly principal + interest: ${formatMoney(preview)} · with escrow: ${formatMoney(preview + (escrowValue ?? 0))}`
          : 'The monthly payment will show here once the amount, rate and term are filled in.'}
      </p>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit">{initial ? 'Save loan' : mode === 'newProperty' ? 'Add property and loan' : 'Add loan'}</button>
      </div>
    </form>
  )
}
