import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ApollonAssistant } from './components/ApollonAssistant'
import { Emblem } from './components/Emblem'
import { Shell } from './components/Shell'
import { displayName } from './lib/format'
import { profileFromSession } from './lib/auth'
import { accountView, latestPositions, PAGES, primaryAccount, riskView, rulesOf, type PageId } from './lib/model'
import { supabase } from './lib/supabase'
import { useDesk } from './lib/useDesk'
import { Info } from './pages/Info'
import { Login } from './pages/Login'
import { Markets } from './pages/Markets'
import { More } from './pages/More'
import { News } from './pages/News'
import { Overview } from './pages/Overview'
import { Recap } from './pages/Recap'
import { Risk } from './pages/Risk'

const LEGACY_PAGES: Record<string, PageId> = {
  platon: 'overview',
  aristoteles: 'overview',
}

function readPage(): PageId {
  const raw = window.location.hash.replace(/^#\/?/, '').split(/[?#]/)[0]
  if (LEGACY_PAGES[raw]) return LEGACY_PAGES[raw]
  return (PAGES as string[]).includes(raw) ? (raw as PageId) : 'overview'
}

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [recap, setRecap] = useState(false)
  const [revealed, setRevealed] = useState(false)
  const [page, setPage] = useState<PageId>(readPage)
  const [now, setNow] = useState(() => new Date())
  const { data, live, error } = useDesk(Boolean(session))

  useEffect(() => {
    void supabase.auth.getSession().then(({ data: payload }) => {
      const next = payload.session
      const pending = sessionStorage.getItem('apollon-recap') === 'pending'
      setSession(next)
      setRecap(Boolean(next) && pending)
      setRevealed(Boolean(next) && !pending)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (!next || event === 'SIGNED_OUT') {
        setRecap(false)
        setRevealed(false)
        sessionStorage.removeItem('apollon-recap')
        return
      }
      if (sessionStorage.getItem('apollon-recap') === 'pending') {
        setRecap(true)
        setRevealed(false)
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const onHash = () => setPage(readPage())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const titles: Record<PageId, string> = {
      overview: 'Übersicht',
      markets: 'Märkte',
      news: 'News',
      risk: 'Risiko',
      info: 'Info',
      more: 'Mehr',
    }
    document.title = session ? `Apollon · ${titles[page]}` : 'Apollon · Trading Desk'
  }, [page, session])

  const minute = Math.floor(now.getTime() / 60000)
  const rules = useMemo(() => rulesOf(data), [data])
  const account = useMemo(
    () => accountView(data.snapshots, new Date(minute * 60000), rules),
    [data.snapshots, minute, rules],
  )
  const positions = useMemo(() => latestPositions(data.positions), [data.positions])
  const risk = useMemo(() => riskView(data, positions.length), [data, positions.length])
  const profile = session ? profileFromSession(session) : null

  function navigate(next: PageId) {
    if (window.location.hash !== `#/${next}`) window.location.hash = `/${next}`
    else setPage(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function continueRecap() {
    sessionStorage.setItem('apollon-recap', 'seen')
    setRecap(false)
    setRevealed(true)
  }

  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="text-center">
          <Emblem size={56} />
          <div className="large-title mt-4 text-[28px]">Apollon</div>
        </div>
      </div>
    )
  }

  if (!session || !profile) return <Login />

  return (
    <>
      {revealed && (
        <Shell
          page={page}
          onNavigate={navigate}
          profile={profile}
          now={now}
          live={live}
          mode={risk.mode}
          account={primaryAccount(risk.accounts)}
          killSwitch={risk.killSwitch}
          onLogout={() => void supabase.auth.signOut()}
          onRecap={() => setRecap(true)}
        >
          {error && (
            <div className="mb-4 rounded-[20px] bg-loss/10 px-4 py-3 text-[15px] text-loss">
              Daten unvollständig: {error}
            </div>
          )}
          {page === 'overview' && <Overview now={now} data={data} account={account} positions={positions} risk={risk} onNavigate={navigate} />}
          {page === 'markets' && <Markets now={now} data={data} positions={positions} />}
          {page === 'news' && <News data={data} />}
          {page === 'risk' && <Risk account={account} risk={risk} data={data} />}
          {page === 'info' && <Info account={account} risk={risk} data={data} />}
          {page === 'more' && <More profile={profile} onNavigate={navigate} onRecap={() => setRecap(true)} onLogout={() => void supabase.auth.signOut()} />}
        </Shell>
      )}
      {revealed && (
        <ApollonAssistant
          ctx={{
            now,
            live,
            loaded: data.loaded,
            name: displayName(profile.username),
            account,
            positions,
            risk,
            data,
          }}
        />
      )}
      {!revealed && (
        <div className="grid min-h-screen place-items-center">
          <Emblem size={64} />
        </div>
      )}
      {recap && <Recap now={now} account={account} positions={positions} risk={risk} data={data} onContinue={continueRecap} />}
    </>
  )
}
