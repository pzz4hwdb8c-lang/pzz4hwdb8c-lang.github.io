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
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-white/7 bg-[#0c0e13]/95 backdrop-blur-xl lg:flex">
        <div className="flex h-[76px] items-center gap-3 border-b border-white/7 px-5">
          <Emblem size={34} />
          <div>
            <div className="display text-[18px] leading-none tracking-[0.22em] text-ink">APOLLON</div>
            <div className="mt-1 text-[11px] tracking-[0.14em] text-mute uppercase">Trading Desk</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Hauptnavigation">
          {NAV.map((item) => (
            <div key={item.id}>
              {item.section && <div className="px-3 pt-4 pb-2 text-[10px] tracking-[0.16em] text-mute uppercase">{item.section}</div>}
              <button type="button" className={cx('nav-btn', page === item.id && 'on')} aria-current={page === item.id ? 'page' : undefined} onClick={() => onNavigate(item.id)}>
                <item.icon size={16} strokeWidth={1.6} />
                <span>{item.label}</span>
                {profile.department === item.id && <span className="chip gold ml-auto !h-5 !px-2 !text-[10px]">Sie</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/7 p-4">
          <div className="flex items-center gap-3 px-1">
            <div className="grid h-9 w-9 place-items-center rounded-full border border-gold/30 bg-gold/10 font-display text-[18px] text-gold-2">
              {name.slice(0, 1)}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-medium">{name}</div>
              <div className="text-[11px] text-mute">{profile.deskRole === 'owner' ? 'Inhaber' : 'Mitglied'}</div>
            </div>
            <button type="button" className="ml-auto rounded-lg p-2 text-mute hover:text-ink" title="Abmelden" onClick={onLogout}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0 lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-white/7 bg-[#08090c]/88 backdrop-blur-xl">
          <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <Emblem size={26} />
              <span className="display text-[15px] tracking-[0.2em]">APOLLON</span>
            </div>
            <div className="hidden min-w-0 lg:block">
              <div className="text-[11px] tracking-[0.16em] text-mute uppercase">{TITLES[page]}</div>
              <h1 className="font-display text-[30px] leading-none tracking-normal text-ink">Willkommen, {name}</h1>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <ModeBadge mode={mode} account={account} className="hidden sm:inline-flex" />
              <span className="chip hidden md:inline-flex" title={live ? 'Realtime verbunden' : 'Realtime getrennt'}>
                <span className={cx('h-1.5 w-1.5 rounded-full', live ? 'bg-profit' : 'bg-mute')} />
                {live ? 'Live' : 'Sync'}
              </span>
              <span className="num hidden text-[12px] text-ink/80 md:inline">
                {berlinClock(now)} <span className="text-mute">MEZ</span>
              </span>
              <span className={cx('chip hidden lg:inline-flex', session.open ? 'gold' : '')}>{session.label}</span>
              <button type="button" className="btn !h-8 !px-3 text-[12px]" onClick={onRecap}>
                Rückblick
              </button>
              <button type="button" className="rounded-lg p-2 text-mute hover:text-ink lg:hidden" title="Abmelden" onClick={onLogout}>
                <LogOut size={16} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 pb-3 lg:hidden">
            <div>
              <div className="text-[11px] tracking-[0.14em] text-mute uppercase">{TITLES[page]}</div>
              <div className="font-display text-[26px] leading-none">Willkommen, {name}</div>
            </div>
            <div className="flex flex-col items-end text-right">
              <div className="num text-[12px]">
                {berlinClock(now)} <span className="text-mute">MEZ</span>
              </div>
              <div className="mt-1 text-[11px] text-gold-2">{session.label}</div>
              <ModeBadge mode={mode} account={account} className="mt-1.5 sm:hidden" />
            </div>
          </div>
          {killSwitch && (
            <div className="border-t border-loss/30 bg-loss/10 px-4 py-2 text-[12.5px] text-[#ffd0d3] sm:px-6 lg:px-8">
              Kill-Switch aktiv. Neue Risiken bleiben gesperrt, bis der Inhaber ihn aufhebt.
            </div>
          )}
        </header>
        <main className="px-4 py-6 pb-28 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">{children}</main>
        <footer className="mx-4 mb-24 flex flex-wrap gap-x-6 gap-y-1 border-t border-white/7 pt-4 text-[11.5px] text-mute sm:mx-6 lg:mx-8 lg:mb-8">
          <span>Apollon Trading Desk · {modeAccountLabel(mode, [account])}</span>
          <span>Kontostand per Terminal-Übertrag · Kurse Yahoo Finance (DELAYED)</span>
          <span>Zeiten in Europe/Berlin</span>
        </footer>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 overflow-hidden border-t border-white/7 bg-[#0c0e13]/95 backdrop-blur-xl lg:hidden" aria-label="Mobile Navigation" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="no-scrollbar flex w-full overflow-x-auto">
          {NAV.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={cx('flex min-w-[72px] flex-1 flex-col items-center gap-1 px-1 py-2.5 text-[10px]', page === item.id ? 'text-gold-2' : 'text-mute')}
              aria-current={page === item.id ? 'page' : undefined}
            >
              <item.icon size={16} strokeWidth={1.6} />
              {item.short}
            </button>
          ))}
        </div>
      </nav>
    </div>
  )
}
