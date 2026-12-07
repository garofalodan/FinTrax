import { useState, type FormEvent } from 'react'
import { parseMoney } from '../../lib/format'
import { PROPERTY_TYPES } from '../../lib/propertyTypes'
import type { Property, PropertyType } from '../../types/realEstate'

export type PropertyInput = Omit<Property, 'id' | 'createdAt'>


interface Props {
  initial?: Property
  submitLabel: string
  onSubmit: (property: PropertyInput) => void
  onCancel: () => void
}

const moneyText = (n?: number) => (n === undefined ? '' : String(n))

export function PropertyForm({ initial, submitLabel, onSubmit, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [address, setAddress] = useState(initial?.address ?? '')
  const [type, setType] = useState<PropertyType>(initial?.type ?? 'single-family')
  const [units, setUnits] = useState(String(initial?.units ?? 1))
  const [purchaseDate, setPurchaseDate] = useState(initial?.purchaseDate ?? '')
  const [purchasePrice, setPurchasePrice] = useState(moneyText(initial?.purchasePrice))
  const [cashInvested, setCashInvested] = useState(moneyText(initial?.cashInvested))
  const [propertyManager, setPropertyManager] = useState(initial?.propertyManager ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [error, setError] = useState('')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Give the property a name.')
    const price = parseMoney(purchasePrice)
    const invested = parseMoney(cashInvested)
    if (price === null || invested === null) return setError('Check the dollar amounts.')
    const unitCount = Math.max(1, Math.floor(Number(units) || 1))
    onSubmit({
      name: name.trim(),
      address: address.trim(),
      type,
      units: unitCount,
      purchaseDate: purchaseDate || undefined,
      purchasePrice: price,
      cashInvested: invested,
      propertyManager: propertyManager.trim() || undefined,
      notes: notes.trim() || undefined,
    })
  }

  return (
    <form className="card property-form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <label>
          Name / nickname*
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Elm St duplex" autoFocus />
        </label>
        <label className="span-2">
          Address
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="123 Elm St, City, ST" />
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
        <label>
          Property manager
          <input value={propertyManager} onChange={(e) => setPropertyManager(e.target.value)} />
        </label>
        <label>
          Purchase date
          <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
        </label>
        <label>
          Purchase price
          <input inputMode="decimal" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="$" />
        </label>
        <label>
          Cash invested
          <input
            inputMode="decimal"
            value={cashInvested}
            onChange={(e) => setCashInvested(e.target.value)}
            placeholder="Down payment + closing + repairs"
          />
        </label>
        <label className="span-3">
          Notes
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit">{submitLabel}</button>
      </div>
    </form>
  )
}
