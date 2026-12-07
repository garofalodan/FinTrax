import { useEffect, useRef, useState } from 'react'

export interface Option<T> {
  value: T
  label: string
}

interface Props<T> {
  label: string
  options: Option<T>[]
  selected: T[]
  onChange: (selected: T[]) => void
  /** Word used in the button, e.g. "properties" → "3 properties". */
  noun: string
}

/** A dropdown with a checkbox for each option, plus "Select all" and "Clear". */
export function MultiSelect<T extends string | number>({ label, options, selected, onChange, noun }: Props<T>) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const chosen = options.filter((o) => selected.includes(o.value))
  const summary =
    chosen.length === 0
      ? `No ${noun}`
      : chosen.length === options.length && options.length > 1
        ? `All ${noun} (${options.length})`
        : chosen.length <= 2
          ? chosen.map((o) => o.label).join(', ')
          : `${chosen.length} ${noun}`

  const toggle = (value: T) =>
    onChange(
      selected.includes(value)
        ? selected.filter((v) => v !== value)
        : options.map((o) => o.value).filter((v) => v === value || selected.includes(v)),
    )

  return (
    <div className="multi-select" ref={root}>
      <span className="multi-label">{label}</span>
      <button
        type="button"
        className="multi-button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="multi-summary">{summary}</span>
        <span aria-hidden>▾</span>
      </button>
      {open && (
        <div className="multi-menu" role="listbox" aria-multiselectable>
          <div className="multi-actions">
            <button type="button" className="link" onClick={() => onChange(options.map((o) => o.value))}>
              Select all
            </button>
            <button type="button" className="link" onClick={() => onChange([])}>
              Clear
            </button>
          </div>
          {options.map((o) => (
            <label key={String(o.value)} className="multi-option">
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
              {o.label}
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
