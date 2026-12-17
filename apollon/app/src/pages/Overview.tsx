import { useMemo, useState } from 'react'
import { CountUp } from '../components/CountUp'
import { EquityCurve } from '../components/EquityCurve'
import { Chip, Empty, ModeBadge, Panel } from '../components/ui'
import { cx, eur, formatBerlin, pct, plain, price, priceDigits, relative, signedPct } from '../lib/format'
import {
  activityLine,
  buildNews,
  entriesFor,
  forexSession,
  journal,
  KIND_LABELS,
  modeAccountLabel,
  primaryAccount,
  tradeKindLabel,
  type AccountView,
  type DeskData,
  type PageId,
  type PositionView,
  type RiskView,
  type TradeKind,
} from '../lib/model'

function Kpi({
  label,
  value,
  format,
  sub,
  tone = '',
  delay = 0,
}: {
  label: string
  value: number | null
  format: (value: number) => string
  sub: string
  tone?: string
  delay?: number
}) {
  return (
    <div className="panel card-hover reveal p-4 sm:p-5" style={{ animationDelay: `${delay}ms` }}>
      <div className="text-[11px] tracking-[0.16em] text-mute uppercase">{label}</div>
      <div className={cx('num mt-2 text-[26px] leading-none sm:text-[28px]', tone)}>
        <CountUp value={value} format={format} />
      </div>
      <div className="num mt-2.5 text-[12px] font-normal tracking-normal text-mute">{sub}</div>
    </div>
  )
}

export function Overview({
  now,
  data,
  account,
  positions,
  risk,
  onNavigate,
}: {
  now: Date
  data: DeskData
  account: AccountView
  positions: PositionView[]
  risk: RiskView
  onNavigate: (page: PageId) => void
}) {
  const session = forexSession(now)
  const trades = useMemo(() => journal(data.trades), [data.trades])
  const [status, setStatus] = useState<'all' | TradeKind>('all')
  const [pair, setPair] = useState('all')
  const [query, setQuery] = useState('')
  const pairs = useMemo(() => [...new Set(trades.map((trade) => trade.pair).filter(Boolean))], [trades])
  const filtered = trades.filter((trade) => {
    if (status !== 'all' && trade.kind !== status) return false
    if (pair !== 'all' && trade.pair !== pair) return false
    if (!query.trim()) return true
    const blob = `${trade.pair} ${trade.action} ${trade.setup} ${trade.lesson || ''}`.toLowerCase()
    return blob.includes(query.trim().toLowerCase())
  })
  const syncLabel = !account.checkedAt
    ? 'Noch kein Sync'
    : account.stale && session.open
      ? 'Sync älter als 20 Minuten'
      : account.stale
        ? 'Letzter Sync gespeichert'
        : 'Terminal-Übertrag aktuell'
  const syncWarn = session.open && (!account.checkedAt || account.stale)
  const platon = entriesFor(data.entries, 'platon')[0]
  const aristoteles = entriesFor(data.entries, 'aristoteles')[0]
  const news = buildNews(data.news, data.entries)[0]
  const tone = (value: number | null) => (value == null ? '' : value > 0 ? 'pos' : value < 0 ? 'neg' : '')

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone={syncWarn ? 'warn' : account.checkedAt ? 'pos' : ''}>
          <span className={cx('h-1.5 w-1.5 rounded-full', syncWarn ? 'bg-gold' : 'bg-profit')} />
          {syncLabel}
        </Chip>
        <Chip>{account.checkedAt ? `Letzter Check ${formatBerlin(account.checkedAt, 'short')} · ${relative(account.checkedAt, now)}` : 'Letzter Check —'}</Chip>
        <Chip tone={session.open ? 'gold' : ''}>{session.open ? `Forex geöffnet · ${session.label}` : 'Forex geschlossen'}</Chip>
        <ModeBadge mode={risk.mode} account={primaryAccount(risk.accounts)} />
        {!risk.liveUnlocked && <Chip>Engine gesperrt</Chip>}
        {risk.killSwitch && <Chip tone="neg">Kill-Switch aktiv</Chip>}
      </div>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Kpi label="Equity" value={account.equity} format={(value) => eur(value)} sub={modeAccountLabel(risk.mode, risk.accounts)} tone="text-gold-2" delay={40} />
        <Kpi label="Kontostand" value={account.balance} format={(value) => eur(value)} sub="Balance" delay={80} />
        <Kpi label="Freie Margin" value={account.freeMargin} format={(value) => eur(value)} sub="Verfügbar" delay={120} />
        <Kpi label="Tages-P&L" value={account.dayPnl} format={(value) => eur(value, 2, true)} sub={account.dayBaseLabel || 'kein Vergleichswert'} tone={tone(account.dayPnl)} delay={160} />
        <Kpi label="Gesamt-P&L" value={account.totalPnl} format={(value) => eur(value, 2, true)} sub={`seit ${eur(account.baseEquity)} · ${signedPct(account.returnPct)} · Ziel ${eur(account.targetEquity)}`} tone={tone(account.totalPnl)} delay={200} />
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-8" eyebrow="Verlauf" title="Equity-Kurve" delay={80}>
          <EquityCurve series={account.series} />
        </Panel>
        <Panel className="xl:col-span-4" eyebrow="Ziel" title={`${eur(account.baseEquity)} → ${eur(account.targetEquity)}`} delay={120}>
          <div className="num text-[28px] text-gold-2">{pct(account.progress, 2)}</div>
          <div className="bar gold mt-4">
            <i style={{ width: `${(Number.isFinite(account.progress) ? account.progress * 100 : 0).toFixed(2)}%` }} />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="text-mute">Rendite auf Startkapital</span>
            <span className={cx('num', tone(account.returnPct))}>{signedPct(account.returnPct)}</span>
          </div>
          <p className="mt-3 text-[13px] text-mute">
            {account.remaining == null ? 'Kein Equity-Wert.' : account.remaining === 0 ? 'Ziel erreicht.' : `Noch ${eur(account.remaining)} bis ${eur(account.targetEquity)}.`}
          </p>
          <div className="mt-5 space-y-3 text-[13px]">
            {session.sessions.map((item) => (
              <div key={item.name}>
                <div className="mb-1.5 flex justify-between">
                  <span className={item.active ? 'text-ink' : 'text-mute'}>{item.name}</span>
                  <span className="num text-mute">{item.startLabel}–{item.endLabel}</span>
                </div>
                <div className={cx('bar', item.active && 'warn')}>
                  <i style={{ width: `${(item.progress * 100).toFixed(1)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <Panel eyebrow="Buch" title="Offene Positionen" right={<span className="text-[12px] text-mute">{positions.length} offen</span>} bodyClass={positions.length ? 'overflow-x-auto px-2 pb-3' : 'px-5 pb-5'}>
        {positions.length === 0 ? (
          <Empty title="Keine offene Position" hint="Laufende Trades erscheinen hier mit Einstieg, Stop, Ziel und aktuellem Ergebnis." />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>Paar</th>
                <th>Richtung</th>
                <th className="r">Lots</th>
                <th className="r">Einstieg</th>
                <th className="r">SL</th>
                <th className="r">TP</th>
                <th className="r">P/L</th>
              </tr>
            </thead>
            <tbody>
              {positions.map((position) => (
                <tr key={position.id}>
                  <td className="font-medium">{position.symbol || '—'}</td>
                  <td><Chip tone={position.long ? 'pos' : 'neg'}>{position.long ? 'Long' : 'Short'}</Chip></td>
                  <td className="r num">{position.lots == null || position.lots === '' ? '—' : String(position.lots)}</td>
                  <td className="r num">{price(position.entry, priceDigits(position.symbol))}</td>
                  <td className="r num neg">{price(position.sl, priceDigits(position.symbol))}</td>
                  <td className="r num pos">{price(position.tp, priceDigits(position.symbol))}</td>
                  <td className={cx('r num', (position.pnl ?? 0) >= 0 ? 'pos' : 'neg')}>{position.pnl == null ? '—' : eur(position.pnl, 2, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel
        eyebrow="Journal"
        title="Trades"
        right={<span className="text-[12px] text-mute">{filtered.length} von {trades.length}</span>}
        bodyClass="px-5 pb-5"
      >
        <div className="mb-4 flex flex-wrap gap-2">
          <select className="field !h-10 !w-auto" value={status} onChange={(event) => setStatus(event.target.value as 'all' | TradeKind)} aria-label="Status">
            <option value="all">Alle Status</option>
            <option value="open">Offen</option>
            <option value="closed">Geschlossen</option>
            <option value="partial">Teilgewinn</option>
            <option value="placed">Platziert</option>
            <option value="cancelled">Storniert</option>
            <option value="other">Sonstiges</option>
          </select>
          <select className="field !h-10 !w-auto" value={pair} onChange={(event) => setPair(event.target.value)} aria-label="Paar">
            <option value="all">Alle Paare</option>
            {pairs.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <input className="field !h-10 max-w-xs" placeholder="Paar, Setup, Lernpunkt …" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Suche" />
        </div>
        {filtered.length === 0 ? (
          <Empty title="Keine Trades für diesen Filter" />
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Zeit</th>
                  <th>Paar</th>
                  <th>Status</th>
                  <th>Setup</th>
                  <th className="r">P/L</th>
                  <th className="r">R</th>
                  <th className="r">Equity</th>
                  <th>Lernpunkt</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((trade) => (
                  <tr key={trade.id}>
                    <td className="num whitespace-nowrap">{trade.when ? formatBerlin(trade.when, 'short') : trade.whenText || '—'}</td>
                    <td className="font-medium">{trade.pair || '—'}</td>
                    <td><Chip tone={trade.kind === 'cancelled' ? 'neg' : trade.kind === 'placed' ? 'warn' : trade.pnl != null && trade.pnl < 0 ? 'neg' : 'pos'}>{tradeKindLabel(trade.kind)}</Chip></td>
                    <td className="max-w-[280px]">
                      <div>{trade.action || '—'}</div>
                      {trade.setup && <div className="text-[12px] text-mute">{trade.setup}</div>}
                    </td>
                    <td className={cx('r num', trade.pnl == null ? '' : trade.pnl > 0 ? 'pos' : trade.pnl < 0 ? 'neg' : '')}>{trade.pnl == null ? '—' : eur(trade.pnl, 2, true)}</td>
                    <td className="r num">{trade.r == null ? '—' : plain(trade.r, 2)}</td>
                    <td className="r num">{trade.equityAfter == null ? '—' : eur(trade.equityAfter)}</td>
                    <td className="max-w-[280px] text-[12.5px] text-mute">{trade.lesson || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        <DeptCard title="Platon" meta={platon ? `${KIND_LABELS[String(platon.kind)] || platon.kind} · ${relative(platon.occurred_at || platon.created_at, now)}` : 'Keine Meldung'} body={String(platon?.title || platon?.body || 'Entscheidungen, Freigaben und Lehren erscheinen hier.')} action="Zur Abteilung" onClick={() => onNavigate('platon')} />
        <DeptCard title="Aristoteles" meta={aristoteles ? `${KIND_LABELS[String(aristoteles.kind)] || aristoteles.kind} · ${relative(aristoteles.occurred_at || aristoteles.created_at, now)}` : 'Keine Meldung'} body={String(aristoteles?.title || aristoteles?.body || 'Setups, Scans und Vorschläge erscheinen hier.')} action="Zur Abteilung" onClick={() => onNavigate('aristoteles')} />
        <DeptCard title="Aktuelle X-News" meta={news ? `${news.sourceLabel} · ${relative(news.at, now)}` : 'Keine Meldung'} body={news?.title || 'Nachrichten von X und den Abteilungen erscheinen im News Hub.'} action="Zum News Hub" onClick={() => onNavigate('news')} />
      </div>

      <Panel eyebrow="Protokoll" title="Letzte Aktivität" delay={40}>
        {data.activity.length === 0 ? (
          <Empty title="Keine Ereignisse im Protokoll" />
        ) : (
          <ul className="divide-y divide-white/7">
            {data.activity.slice(0, 8).map((row, index) => {
              const line = activityLine(row)
              return (
                <li key={String(row.id ?? index)} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                  <div>
                    <div className="text-[13.5px]">{line.title}</div>
                    {line.detail && <div className="text-[12px] text-mute">{line.detail}</div>}
                  </div>
                  <span className="num text-[12px] text-mute">{formatBerlin(row.occurred_at || row.created_at, 'short')}</span>
                </li>
              )
            })}
          </ul>
        )}
      </Panel>
    </div>
  )
}

function DeptCard({ title, meta, body, action, onClick }: { title: string; meta: string; body: string; action: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="panel card-hover reveal p-5 text-left">
      <div className="text-[11px] tracking-[0.16em] text-gold-2 uppercase">{title}</div>
      <div className="num mt-1 text-[11px] text-mute">{meta}</div>
      <p className="mt-2 line-clamp-3 min-h-[3.6em] text-[13.5px] leading-relaxed text-ink/85">{body}</p>
      <div className="mt-4 text-[12.5px] text-gold-2">{action}</div>
    </button>
  )
}
