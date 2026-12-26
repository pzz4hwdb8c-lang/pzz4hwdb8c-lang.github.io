import type { ReactNode } from 'react'
import { CandlestickChart, Info, Landmark, LayoutDashboard, LineChart, LogOut, Newspaper, Shield } from 'lucide-react'
import { Emblem } from './Emblem'
import { ModeBadge } from './ui'
import { berlinClock, cx, displayName } from '../lib/format'
import { modeAccountLabel } from '../lib/model'
import type { Profile } from '../lib/auth'
import type { PageId } from '../lib/model'
import { forexSession } from '../lib/model'

const NAV: Array<{ id: PageId; label: string; short: string; icon: typeof LayoutDashboard; section?: string }> = [
  { id: 'overview', label: 'Übersicht', short: 'Desk', icon: LayoutDashboard },
  { id: 'markets', label: 'Märkte', short: 'Märkte', icon: CandlestickChart },
  { id: 'news', label: 'News', short: 'News', icon: Newspaper },
  { id: 'risk', label: 'Risiko', short: 'Risiko', icon: Shield },
  { id: 'platon', label: 'Platon', short: 'Platon', icon: Landmark, section: 'Abteilungen' },
  { id: 'aristoteles', label: 'Aristoteles', short: 'Aristoteles', icon: LineChart },
  { id: 'info', label: 'Info', short: 'Info', icon: Info, section: 'System' },
]

const TITLES: Record<PageId, string> = {
  overview: 'Übersicht',
  markets: 'Märkte',
  news: 'News',
  risk: 'Risiko',
  platon: 'Platon',
  aristoteles: 'Aristoteles',
  info: 'Info',
}

export function Shell({
  page,
  onNavigate,
  profile,
  now,
  live,
  mode,
  account,
  killSwitch,
  onLogout,
  onRecap,
  children,
}: {
  page: PageId
  onNavigate: (page: PageId) => void
  profile: Profile
  now: Date
  live: boolean
  mode: string
  account: string
  killSwitch: boolean
  onLogout: () => void
  onRecap: () => void
  children: ReactNode
}) {
  const name = displayName(profile.username)
  const session = forexSession(now)
  return (
    <div className="min-h-screen bg-canvas">
      <aside className="material fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-separator lg:flex">
        <div className="flex h-[72px] items-center gap-3 px-4">
          <Emblem size={32} />
          <div>
            <div className="text-[17px] font-semibold leading-none tracking-tight text-ink">Apollon</div>
            <div className="mt-1 text-[12px] text-mute">Trading Desk</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-2" aria-label="Hauptnavigation">
          {NAV.map((item) => (
            <div key={item.id}>
              {item.section && <div className="px-2.5 pt-4 pb-1.5 text-[12px] font-semibold text-mute">{item.section}</div>}
              <button type="button" className={cx('nav-btn', page === item.id && 'on')} aria-current={page === item.id ? 'page' : undefined} onClick={() => onNavigate(item.id)}>
                <item.icon size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
                {profile.department === item.id && <span className="chip ml-auto !h-5 !px-2 !text-[10px]">Sie</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="border-t border-separator p-3">
          <div className="flex items-center gap-3 rounded-xl px-1 py-1">
            <div className="grid h-8 w-8 place-items-center rounded-full bg-gold text-[14px] font-semibold text-white">
              {name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium">{name}</div>
              <div className="text-[12px] text-mute">{profile.deskRole === 'owner' ? 'Inhaber' : 'Mitglied'}</div>
            </div>
            <button type="button" className="ml-auto rounded-lg p-2 text-mute hover:text-ink" title="Abmelden" onClick={onLogout}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-[260px]">
        <header className="material sticky top-0 z-20 border-b border-separator">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <Emblem size={28} />
              <span className="text-[17px] font-semibold tracking-tight">Apollon</span>
            </div>
            <div className="hidden min-w-0 lg:block">
              <div className="text-[13px] text-mute">{name} · {session.open ? session.label : 'Forex geschlossen'}</div>
              <h1 className="large-title text-[32px] leading-none text-ink">{TITLES[page]}</h1>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <ModeBadge mode={mode} account={account} className="hidden sm:inline-flex" />
              <span className="chip hidden md:inline-flex" title={live ? 'Realtime verbunden' : 'Realtime getrennt'}>
                <span className={cx('h-1.5 w-1.5 rounded-full', live ? 'bg-profit' : 'bg-mute')} />
                {live ? 'Live' : 'Sync'}
              </span>
              <span className="num hidden text-[13px] text-mute md:inline">
                {berlinClock(now)} MEZ
              </span>
              <button type="button" className="btn !h-8 !px-3 text-[13px]" onClick={onRecap}>
                Rückblick
              </button>
              <button type="button" className="rounded-lg p-2 text-gold lg:hidden" title="Abmelden" onClick={onLogout}>
                <LogOut size={16} />
              </button>
            </div>
          </div>
          <div className="px-4 pb-3 lg:hidden">
            <h1 className="large-title text-[34px] leading-none">{TITLES[page]}</h1>
            <div className="mt-2 flex items-center justify-between gap-3">
              <div className="text-[13px] text-mute">{session.label}</div>
              <div className="flex items-center gap-2">
                <ModeBadge mode={mode} account={account} className="sm:hidden" />
                <span className="num text-[12px] text-mute">{berlinClock(now)}</span>
              </div>
            </div>
          </div>
          {killSwitch && (
            <div className="border-t border-loss/20 bg-loss/10 px-4 py-2 text-[13px] text-loss sm:px-6 lg:px-8">
              Kill-Switch aktiv. Neue Risiken bleiben gesperrt, bis der Inhaber ihn aufhebt.
            </div>
          )}
        </header>
        <main className="px-4 py-5 pb-28 sm:px-6 lg:px-8 lg:py-6 lg:pb-10">{children}</main>
        <footer className="mx-4 mb-24 flex flex-wrap gap-x-6 gap-y-1 border-t border-separator pt-4 text-[12px] text-mute sm:mx-6 lg:mx-8 lg:mb-8">
          <span>Apollon Trading Desk · {modeAccountLabel(mode, [account])}</span>
          <span>Kontostand per Terminal-Übertrag · Kurse Yahoo Finance (DELAYED)</span>
          <span>Zeiten in Europe/Berlin</span>
        </footer>
      </div>

      <nav className="material fixed inset-x-0 bottom-0 z-30 overflow-hidden border-t border-separator lg:hidden" aria-label="Mobile Navigation" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="no-scrollbar flex w-full overflow-x-auto">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={cx('flex min-w-[72px] flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-medium', page === item.id ? 'text-gold' : 'text-mute')}
              aria-current={page === item.id ? 'page' : undefined}
            >
              <item.icon size={20} strokeWidth={page === item.id ? 2.1 : 1.7} />
              {item.short}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
