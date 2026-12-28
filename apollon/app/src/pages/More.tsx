import { ChevronRight, Info, Landmark, LineChart, LogOut } from 'lucide-react'
import { AppearanceSwitch } from '../components/AppearanceSwitch'
import type { Profile } from '../lib/auth'
import type { PageId } from '../lib/model'

const ROWS: Array<{ id: PageId; label: string; detail: string; icon: typeof Info }> = [
  { id: 'platon', label: 'Platon', detail: 'Entscheidungen und Freigaben', icon: Landmark },
  { id: 'aristoteles', label: 'Aristoteles', detail: 'Setups, Scans und Vorschläge', icon: LineChart },
  { id: 'info', label: 'Info', detail: 'Konto, Regeln und Datenquellen', icon: Info },
]

export function More({
  profile,
  onNavigate,
  onRecap,
  onLogout,
}: {
  profile: Profile
  onNavigate: (page: PageId) => void
  onRecap: () => void
  onLogout: () => void
}) {
  return (
    <div className="page-enter space-y-6">
      <section>
        <h2 className="px-4 pb-2 text-[13px] font-normal text-mute">Erscheinungsbild</h2>
        <div className="panel p-4">
          <AppearanceSwitch />
        </div>
      </section>

      <section>
        <h2 className="px-4 pb-2 text-[13px] font-normal text-mute">Abteilungen</h2>
        <div className="panel overflow-hidden">
          {ROWS.filter((row) => row.id !== 'info').map((row) => (
            <button key={row.id} type="button" className="list-row" onClick={() => onNavigate(row.id)}>
              <row.icon size={22} strokeWidth={1.8} className="text-gold" />
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-[17px]">{row.label}</span>
                <span className="block text-[13px] text-mute">{row.detail}</span>
              </span>
              {profile.department === row.id && <span className="text-[15px] text-mute">Sie</span>}
              <ChevronRight size={18} className="text-mute" />
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="px-4 pb-2 text-[13px] font-normal text-mute">System</h2>
        <div className="panel overflow-hidden">
          <button type="button" className="list-row" onClick={() => onNavigate('info')}>
            <Info size={22} strokeWidth={1.8} className="text-gold" />
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[17px]">Info</span>
              <span className="block text-[13px] text-mute">Konto, Regeln und Datenquellen</span>
            </span>
            <ChevronRight size={18} className="text-mute" />
          </button>
          <button type="button" className="list-row" onClick={onRecap}>
            <span className="min-w-0 flex-1 text-left text-[17px]">Rückblick</span>
            <ChevronRight size={18} className="text-mute" />
          </button>
          <button type="button" className="list-row text-loss" onClick={onLogout}>
            <LogOut size={22} strokeWidth={1.8} />
            <span className="min-w-0 flex-1 text-left text-[17px]">Abmelden</span>
          </button>
        </div>
      </section>
    </div>
  )
}
