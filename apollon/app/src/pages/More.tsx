import { ChevronRight, Info, LogOut } from 'lucide-react'
import { AppearanceSwitch } from '../components/AppearanceSwitch'
import type { Profile } from '../lib/auth'
import type { PageId } from '../lib/model'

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
        <h2 className="px-4 pb-2 text-[13px] font-normal text-mute">Konto</h2>
        <div className="panel overflow-hidden">
          <div className="list-row">
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[17px]">{profile.deskRole === 'owner' ? 'Inhaber' : 'Mitglied'}</span>
              <span className="block text-[13px] text-mute">Persönlicher Zugang zum Apollon Desk</span>
            </span>
          </div>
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
