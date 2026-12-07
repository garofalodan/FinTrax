import { RealEstatePage } from './features/realEstate/RealEstatePage'
import { RealEstateProvider } from './lib/RealEstateProvider'

const SECTIONS = [
  { id: 'real-estate', label: 'Real Estate', ready: true },
  { id: 'accounts', label: 'Accounts', ready: false },
  { id: 'spending', label: 'Spending', ready: false },
  { id: 'retirement', label: 'Retirement', ready: false },
]

export default function App() {
  return (
    <RealEstateProvider>
      <header className="app-header">
        <div className="brand">FinTrax</div>
        <nav>
          {SECTIONS.map((s) => (
            <button
              key={s.id}
              className={s.ready ? 'nav-item active' : 'nav-item'}
              disabled={!s.ready}
              title={s.ready ? undefined : 'Coming soon'}
            >
              {s.label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        <RealEstatePage />
      </main>
    </RealEstateProvider>
  )
}
