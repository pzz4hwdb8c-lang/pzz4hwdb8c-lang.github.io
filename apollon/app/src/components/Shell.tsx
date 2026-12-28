import { useEffect, useState, type ReactNode } from 'react'
import { CandlestickChart, Info, Landmark, LayoutDashboard, LineChart, LogOut, MoreHorizontal, Newspaper, PanelLeft, Shield } from 'lucide-react'
import { Emblem } from './Emblem'
import { ModeBadge } from './ui'
import { berlinClock, cx, displayName } from '../lib/format'
import { modeAccountLabel } from '../lib/model'
import type { Profile } from '../lib/auth'
import type { PageId } from '../lib/model'
import { forexSession } from '../lib/model'

const NAV: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard; section?: string }> = [
  { id: 'overview', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'markets', label: 'Märkte', icon: CandlestickChart },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'risk', label: 'Risiko', icon: Shield },
  { id: 'platon', label: 'Platon', icon: Landmark, section: 'Abteilungen' },
  { id: 'aristoteles', label: 'Aristoteles', icon: LineChart },
  { id: 'info', label: 'Info', icon: Info, section: 'System' },
]

const TABS: Array<{ id: PageId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'markets', label: 'Märkte', icon: CandlestickChart },
  { id: 'news', label: 'News', icon: Newspaper },
  { id: 'risk', label: 'Risiko', icon: Shield },
  { id: 'more', label: 'Mehr', icon: MoreHorizontal },
]

const TITLES: Record<PageId, string> = {
  overview: 'Übersicht',
  markets: 'Märkte',
  news: 'News',
  risk: 'Risiko',
  platon: 'Platon',
  aristoteles: 'Aristoteles',
  info: 'Info',
  more: 'Mehr',
}

const MORE_PAGES: PageId[] = ['more', 'platon', 'aristoteles', 'info']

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
  const [collapsed, setCollapsed] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)

  useEffect(() => {
    const onScroll = () => setCollapsed(window.scrollY > 28)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [page])

  return (
    <div className="min-h-screen bg-canvas">
      <aside className={cx('material fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-separator lg:flex', !sidebarOpen && 'lg:hidden')}>
        <div className="flex h-[52px] items-center gap-3 px-4">
          <Emblem size={28} />
          <div className="text-[15px] font-semibold tracking-tight text-ink">Apollon</div>
        </div>
        <nav className="flex-1 overflow-y-auto px-2 py-1" aria-label="Hauptnavigation">
          {NAV.map((item) => (
            <div key={item.id}>
              {item.section && <div className="px-3 pt-4 pb-1 text-[13px] text-mute">{item.section}</div>}
              <button type="button" className={cx('nav-btn', page === item.id && 'on')} aria-current={page === item.id ? 'page' : undefined} onClick={() => onNavigate(item.id)}>
                <item.icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {profile.department === item.id && <span className="ml-auto text-[13px] text-mute">Sie</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="px-4 py-3 text-[13px] text-mute">
          {name} · {profile.deskRole === 'owner' ? 'Inhaber' : 'Mitglied'}
        </div>
      </aside>

      <div className={cx('min-w-0', sidebarOpen && 'lg:pl-[260px]')}>
        <header className="material sticky top-0 z-20 border-b border-separator">
          <div className="flex min-h-11 items-center gap-2 px-3 py-1.5 sm:px-5 lg:px-6">
            <button type="button" className="icon-btn hidden lg:inline-flex" title={sidebarOpen ? 'Seitenleiste ausblenden' : 'Seitenleiste einblenden'} aria-pressed={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>
              <PanelLeft size={18} />
            </button>
            <h1 className={cx('min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight', !collapsed && 'invisible')}>
              {TITLES[page]}
            </h1>
            <div className="ml-auto flex items-center gap-1">
              <ModeBadge mode={mode} account={account} className="hidden sm:inline-flex" />
              <span className="chip hidden md:inline-flex" title={live ? 'Realtime verbunden' : 'Realtime getrennt'}>
                <span className={cx('h-1.5 w-1.5 rounded-full', live ? 'bg-profit' : 'bg-mute')} />
                {live ? 'Live' : 'Sync'}
              </span>
              <span className="num hidden px-2 text-[13px] text-mute lg:inline">{berlinClock(now)}</span>
              <button type="button" className="btn !h-11 !px-3 text-[15px]" onClick={onRecap}>Rückblick</button>
              <button type="button" className="icon-btn" title="Abmelden" onClick={onLogout}>
                <LogOut size={18} />
              </button>
            </div>
          </div>
          <div className={cx('px-4 pb-3 transition-opacity sm:px-5 lg:px-6', collapsed && 'hidden')}>
            <h1 className="large-title text-[34px] leading-none">{TITLES[page]}</h1>
            <p className="mt-1 text-[15px] text-mute">{session.open ? session.label : 'Forex geschlossen'} · {modeAccountLabel(mode, [account])}</p>
          </div>
          {killSwitch && (
            <div className="border-t border-loss/20 bg-loss/10 px-4 py-2 text-[15px] text-loss sm:px-6">
              Kill-Switch aktiv. Neue Risiken bleiben gesperrt, bis der Inhaber ihn aufhebt.
            </div>
          )}
        </header>
        <main className="px-4 py-4 pb-28 sm:px-6 lg:px-6 lg:pb-8">{children}</main>
        <footer className="mx-4 mb-24 flex flex-wrap gap-x-6 gap-y-1 pt-2 text-[13px] text-mute sm:mx-6 lg:mx-6 lg:mb-6">
          <span>Kontostand per Terminal-Übertrag · Kurse Yahoo Finance (DELAYED)</span>
          <span>Zeiten in Europe/Berlin</span>
        </footer>
      </div>

      <nav className="material fixed inset-x-0 bottom-0 z-30 border-t border-separator lg:hidden" aria-label="Mobile Navigation" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="grid grid-cols-5">
          {TABS.map((item) => {
            const on = item.id === 'more' ? MORE_PAGES.includes(page) : page === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={cx('flex min-h-12 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium', on ? 'text-gold' : 'text-mute')}
                aria-current={on ? 'page' : undefined}
              >
                <item.icon size={22} strokeWidth={on ? 2.2 : 1.7} />
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
