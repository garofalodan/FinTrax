import { useState } from 'react'
import { McKennaPage } from './features/mckenna/McKennaPage'
import { RealEstatePage } from './features/realEstate/RealEstatePage'
import { RealEstateProvider } from './lib/RealEstateProvider'

type SectionId = 'real-estate' | 'mckenna' | 'accounts' | 'spending' | 'retirement'

const SECTIONS: { id: SectionId; label: string; ready: boolean }[] = [
  { id: 'real-estate', label: 'Real Estate', ready: true },
  { id: 'mckenna', label: 'McKenna Investments', ready: true },
  { id: 'accounts', label: 'Accounts', ready: false },
  { id: 'spending', label: 'Spending', ready: false },
  { id: 'retirement', label: 'Retirement', ready: false },
]

export default function App() {
  const [section, setSection] = useState<SectionId>('real-estate')

  return (
    <RealEstateProvider>
      <header className="app-header">
        <div className="brand">FinTrax</div>
        <nav>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              className={s.id === section ? 'nav-item active' : 'nav-item'}
              disabled={!s.ready}
              title={s.ready ? undefined : 'Coming soon'}
              aria-current={s.id === section ? 'page' : undefined}
              onClick={() => setSection(s.id)}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </header>
      <main>{section === 'mckenna' ? <McKennaPage /> : <RealEstatePage />}</main>
    </RealEstateProvider>
  )
}
