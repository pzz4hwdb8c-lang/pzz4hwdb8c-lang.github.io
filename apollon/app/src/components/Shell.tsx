import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { CandlestickChart, Info, Landmark, LayoutDashboard, LineChart, LogOut, MoreHorizontal, Newspaper, PanelLeft, Shield } from 'lucide-react'
import { AppearanceSwitch } from './AppearanceSwitch'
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
  const tabbar = useRef<HTMLElement>(null)
  const [pill, setPill] = useState({ left: 6, width: 0 })
  const activeTab = MORE_PAGES.includes(page) ? 'more' : page

  useEffect(() => {
    const onScroll = () => setCollapsed(window.scrollY > 28)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [page])

  useLayoutEffect(() => {
    const node = tabbar.current
    if (!node) return
    const active = node.querySelector<HTMLElement>('[data-on="true"]')
    if (!active) return
    setPill({ left: active.offsetLeft, width: active.offsetWidth })
  }, [activeTab])

  return (
    <div className="desk-shell">
      <aside className={cx('sidebar-float liquid-glass', !sidebarOpen && 'closed')} aria-hidden={!sidebarOpen}>
        <div className="flex h-[64px] items-center gap-3 px-4">
          <Emblem size={32} />
          <div>
            <div className="text-[17px] font-semibold tracking-tight text-ink">Apollon</div>
            <div className="text-[12px] text-mute">Trading Desk</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-1" aria-label="Hauptnavigation">
          {NAV.map((item) => (
            <div key={item.id}>
              {item.section && <div className="px-3 pt-4 pb-1 text-[13px] font-medium text-mute">{item.section}</div>}
              <button type="button" className={cx('nav-btn', page === item.id && 'on')} aria-current={page === item.id ? 'page' : undefined} onClick={() => onNavigate(item.id)}>
                <item.icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {profile.department === item.id && <span className="ml-auto text-[13px] text-mute">Sie</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="px-4 py-4">
          <div className="rounded-[18px] bg-[var(--fill)] px-3 py-3">
            <div className="truncate text-[14px] font-semibold">{name}</div>
            <div className="text-[12px] text-mute">{profile.deskRole === 'owner' ? 'Inhaber' : 'Mitglied'}</div>
          </div>
        </div>
      </aside>

      <div className={cx('desk-main min-w-0', !sidebarOpen && 'sidebar-closed')}>
        <header className="toolbar-float liquid-glass">
          <div className="flex min-h-12 items-center gap-2 px-2 py-1.5 sm:px-3">
            <button type="button" className="icon-btn hidden lg:inline-flex" title={sidebarOpen ? 'Seitenleiste ausblenden' : 'Seitenleiste einblenden'} aria-pressed={sidebarOpen} onClick={() => setSidebarOpen((open) => !open)}>
              <PanelLeft size={18} />
            </button>
            <h1 className={cx('hidden min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight lg:block', !collapsed && 'lg:invisible')}>
              {TITLES[page]}
            </h1>
            <div className="min-w-0 flex-1 lg:hidden" />
            <div className="ml-auto flex items-center gap-1">
              <ModeBadge mode={mode} account={account} className="hidden sm:inline-flex" />
              <span className="chip hidden md:inline-flex" title={live ? 'Realtime verbunden' : 'Realtime getrennt'}>
                <span className={cx('h-1.5 w-1.5 rounded-full', live ? 'bg-profit' : 'bg-mute')} />
                {live ? 'Live' : 'Sync'}
              </span>
              <span className="num hidden px-2 text-[13px] text-mute xl:inline">{berlinClock(now)}</span>
              <AppearanceSwitch compact />
              <button type="button" className="btn !h-11 !px-3 text-[15px]" onClick={onRecap}>Rückblick</button>
              <button type="button" className="icon-btn" title="Abmelden" onClick={onLogout}>
                <LogOut size={18} />
              </button>
            </div>
          </div>
          <div className={cx('px-4 pb-3 transition-all duration-300 sm:px-5', collapsed && 'hidden')}>
            <h1 className="large-title text-[34px] leading-none">{TITLES[page]}</h1>
            <p className="mt-1 text-[15px] text-mute">{session.open ? session.label : 'Forex geschlossen'} · {modeAccountLabel(mode, [account])}</p>
          </div>
          {killSwitch && (
            <div className="mx-3 mb-3 rounded-2xl bg-loss/10 px-4 py-2 text-[15px] text-loss">
              Kill-Switch aktiv. Neue Risiken bleiben gesperrt, bis der Inhaber ihn aufhebt.
            </div>
          )}
        </header>
        <div className="scroll-edge" />
        <main className="px-4 py-4 pb-36 sm:px-6 lg:px-6 lg:pb-10">{children}</main>
        <footer className="mx-4 mb-36 flex flex-wrap gap-x-6 gap-y-1 pt-2 text-[13px] text-mute sm:mx-6 lg:mx-6 lg:mb-8">
          <span>Kontostand per Terminal-Übertrag · Kurse Yahoo Finance (DELAYED)</span>
          <span>Zeiten in Europe/Berlin</span>
        </footer>
      </div>

      <nav ref={tabbar} className="tabbar-float liquid-glass lg:hidden" aria-label="Mobile Navigation">
        <span className="tab-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
        {TABS.map((item) => {
          const on = item.id === activeTab
          return (
            <button
              key={item.id}
              type="button"
              data-on={on ? 'true' : 'false'}
              onClick={() => onNavigate(item.id)}
              className={cx('tab-btn', on && 'on')}
              aria-current={on ? 'page' : undefined}
            >
              <item.icon size={22} strokeWidth={on ? 2.2 : 1.7} />
              {item.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
