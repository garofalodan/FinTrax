import { useRef, useState } from 'react'
import { isRealEstateData, useRealEstate } from '../../lib/realEstateStore'
import type { ID } from '../../types/realEstate'
import { PropertyDetail } from './PropertyDetail'
import { PropertyList } from './PropertyList'

const CURRENT_YEAR = new Date().getFullYear()

export function RealEstatePage() {
  const { data, dispatch } = useRealEstate()
  const [openId, setOpenId] = useState<ID | null>(null)
  const [year, setYear] = useState(CURRENT_YEAR)
  const fileInput = useRef<HTMLInputElement>(null)

  const open = data.properties.find((p) => p.id === openId)

  const years = new Set<number>([CURRENT_YEAR, year])
  for (const c of data.cashFlows) years.add(Number(c.month.slice(0, 4)))
  const yearOptions = [...years].sort((a, b) => b - a)

  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `fintrax-real-estate-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const restoreBackup = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text())
      if (!isRealEstateData(parsed)) throw new Error('bad shape')
      if (window.confirm('Replace all Real Estate data in this browser with the backup?')) {
        dispatch({ type: 'replaceAll', data: { ...parsed, balances: parsed.balances ?? [] } })
        setOpenId(null)
      }
    } catch {
      window.alert('That file is not a FinTrax Real Estate backup.')
    }
  }

  return (
    <div className="page">
      <div className="toolbar">
        <label className="inline">
          Year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {yearOptions.map((y) => (
              <option key={y}>{y}</option>
            ))}
            <option value={Math.min(...yearOptions) - 1}>{Math.min(...yearOptions) - 1}</option>
          </select>
        </label>
        <div className="spacer" />
        <button className="secondary small" onClick={downloadBackup}>
          Download backup
        </button>
        <button className="secondary small" onClick={() => fileInput.current?.click()}>
          Restore backup
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void restoreBackup(file)
            e.target.value = ''
          }}
        />
      </div>

      {open ? (
        <PropertyDetail property={open} year={year} onBack={() => setOpenId(null)} />
      ) : (
        <PropertyList year={year} onOpen={setOpenId} />
      )}
    </div>
  )
}
