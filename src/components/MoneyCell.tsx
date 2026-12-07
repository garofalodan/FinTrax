import { useState, type KeyboardEvent } from 'react'
import { formatMoney, parseMoney } from '../lib/format'

interface Props {
  value: number | undefined
  onChange: (value: number | undefined) => void
  row: number
  col: number
  label: string
}

/**
 * A spreadsheet-style cell for dollar amounts. Shows "$1,234.00" normally and
 * the raw number while editing. Enter / arrow keys move between cells.
 */
export function MoneyCell({ value, onChange, row, col, label }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const editing = draft !== null

  const commit = () => {
    if (draft === null) return
    const parsed = parseMoney(draft)
    if (parsed === null) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    if (parsed !== value) onChange(parsed)
    setDraft(null)
  }

  const moveTo = (r: number, c: number) => {
    const next = document.querySelector<HTMLInputElement>(`input[data-cell="${r}:${c}"]`)
    next?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const moves: Record<string, [number, number]> = {
      Enter: [e.shiftKey ? row - 1 : row + 1, col],
      ArrowDown: [row + 1, col],
      ArrowUp: [row - 1, col],
    }
    if (e.key === 'Escape') {
      setDraft(null)
      setInvalid(false)
      e.currentTarget.blur()
      return
    }
    const target = moves[e.key]
    if (target) {
      e.preventDefault()
      commit()
      moveTo(...target)
    }
  }

  return (
    <input
      className={`cell-input${invalid ? ' invalid' : ''}${value && value < 0 ? ' negative' : ''}`}
      data-cell={`${row}:${col}`}
      aria-label={label}
      inputMode="decimal"
      value={editing ? draft : value === undefined ? '' : formatMoney(value)}
      onFocus={(e) => {
        setDraft(value === undefined ? '' : String(value))
        requestAnimationFrame(() => e.target.select())
      }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKeyDown}
    />
  )
}
