import { useState } from 'react'
import { formatMoney } from '../../lib/format'
import { propertyTypeLabel } from '../../lib/propertyTypes'
import { useRealEstate } from '../../lib/realEstateStore'
import type { ID } from '../../types/realEstate'
import { PropertyForm } from './PropertyForm'

/** Add, edit and delete properties. */
export function ManageProperties({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useRealEstate()
  const [editing, setEditing] = useState<ID | 'new' | null>(null)
  const hasSamples = data.properties.some((p) => p.isSample)
  const current = data.properties.find((p) => p.id === editing)

  return (
    <div className="card manage">
      <div className="section-head">
        <h2>Manage properties</h2>
        <div className="row-actions">
          {hasSamples && (
            <button
              className="secondary small"
              onClick={() => {
                if (window.confirm('Remove the 7 sample properties and anything entered for them?'))
                  dispatch({ type: 'removeSamples' })
              }}
            >
              Remove sample properties
            </button>
          )}
          <button className="small" onClick={() => setEditing('new')}>
            + Add property
          </button>
          <button className="secondary small" onClick={onClose}>
            Done
          </button>
        </div>
      </div>

      {editing === 'new' && (
        <PropertyForm
          submitLabel="Add property"
          onCancel={() => setEditing(null)}
          onSubmit={(property) => {
            dispatch({ type: 'addProperty', property })
            setEditing(null)
          }}
        />
      )}
      {current && (
        <PropertyForm
          key={current.id}
          initial={current}
          submitLabel="Save changes"
          onCancel={() => setEditing(null)}
          onSubmit={(changes) => {
            dispatch({ type: 'updateProperty', id: current.id, changes })
            setEditing(null)
          }}
        />
      )}

      {data.properties.length === 0 ? (
        <p className="muted">No properties yet.</p>
      ) : (
        <table className="list-table">
          <thead>
            <tr>
              <th>Property</th>
              <th>Type</th>
              <th className="num">Purchase price</th>
              <th className="num">Cash invested</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data.properties.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>{p.name}</strong>
                  {p.isSample && <span className="badge">Sample</span>}
                  {p.address && <div className="muted">{p.address}</div>}
                </td>
                <td>
                  {propertyTypeLabel(p.type)}
                  {p.units > 1 && <span className="muted"> · {p.units} units</span>}
                </td>
                <td className="num">{p.purchasePrice !== undefined ? formatMoney(p.purchasePrice) : '—'}</td>
                <td className="num">{p.cashInvested !== undefined ? formatMoney(p.cashInvested) : '—'}</td>
                <td className="num">
                  <button className="link" onClick={() => setEditing(p.id)}>
                    Edit
                  </button>
                  <button
                    className="link danger-link"
                    onClick={() => {
                      if (window.confirm(`Delete ${p.name} and all of its numbers?`))
                        dispatch({ type: 'deleteProperty', id: p.id })
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
