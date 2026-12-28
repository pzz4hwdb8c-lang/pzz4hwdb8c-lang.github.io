import { CountUp } from '../components/CountUp'
import { Emblem } from '../components/Emblem'
import { ModeBadge } from '../components/ui'
import { eur, formatBerlin, pct, relative, signedPct } from '../lib/format'
import { buildNews, entriesFor, primaryAccount, type AccountView, type PositionView, type RiskView, type DeskData } from '../lib/model'

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[18px] bg-[var(--fill)] px-4 py-3">
      <div className="text-[12px] font-medium text-mute">{label}</div>
      <div className="num mt-1 text-[18px] font-semibold text-ink">{value}</div>
    </div>
  )
}

function Highlight({ title, meta, body, empty }: { title: string; meta: string; body: string; empty: string }) {
  return (
    <div className="rounded-[18px] bg-[var(--fill)] px-4 py-3">
      <div className="text-[13px] font-semibold text-gold">{title}</div>
      <div className="num mt-1 text-[12px] text-mute">{meta}</div>
      <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-ink/85">{body || empty}</p>
    </div>
  )
}

export function Recap({
  now,
  account,
  positions,
  risk,
  data,
  onContinue,
}: {
  now: Date
  account: AccountView
  positions: PositionView[]
  risk: RiskView
  data: DeskData
  onContinue: () => void
}) {
  const platon = entriesFor(data.entries, 'platon')[0]
  const aristoteles = entriesFor(data.entries, 'aristoteles')[0]
  const news = buildNews(data.news, data.entries)[0]
  const floating = positions.reduce((sum, position) => sum + (position.pnl ?? 0), 0)
  return (
    <div className="modal-bg fixed inset-0 z-50 grid place-items-end bg-black/35 px-0 py-0 backdrop-blur-md sm:place-items-center sm:px-4 sm:py-8">
      <div className="modal-card liquid-glass max-h-[92vh] w-full max-w-[760px] overflow-y-auto rounded-t-[28px] p-6 sm:rounded-[28px] sm:p-8" role="dialog" aria-modal="true" aria-labelledby="recap-title">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-mute/40 sm:hidden" aria-hidden="true" />
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Emblem size={36} />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-mute">Apollon</div>
            <h2 id="recap-title" className="large-title text-[28px] leading-none sm:text-[32px]">
              Rückblick
            </h2>
          </div>
          <ModeBadge mode={risk.mode} account={primaryAccount(risk.accounts)} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <div className="rounded-[18px] bg-[var(--fill)] px-4 py-3">
            <div className="text-[12px] font-medium text-mute">Equity</div>
            <div className="num mt-1 text-[18px] font-semibold"><CountUp value={account.equity} format={(value) => eur(value)} /></div>
          </div>
          <Metric label="Tages-P&L" value={eur(account.dayPnl, 2, true)} />
          <Metric label="Gesamt-P&L" value={`${eur(account.totalPnl, 2, true)} · ${signedPct(account.returnPct)}`} />
          <Metric label="Offene Positionen" value={data.loaded ? `${positions.length}${positions.length ? ` · ${eur(floating, 2, true)}` : ''}` : '—'} />
          <Metric label="Risiko-Auslastung" value={data.loaded ? pct(risk.exposure.total, 1) : '—'} />
          <Metric label="Letzter Sync" value={account.checkedAt ? `${formatBerlin(account.checkedAt, 'short')} · ${relative(account.checkedAt, now)}` : '—'} />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Highlight title="Entscheidung" meta={platon ? formatBerlin(platon.occurred_at || platon.created_at, 'short') : '—'} body={String(platon?.title || platon?.body || '')} empty="Keine aktuelle Entscheidung." />
          <Highlight title="Marktanalyse" meta={aristoteles ? formatBerlin(aristoteles.occurred_at || aristoteles.created_at, 'short') : '—'} body={String(aristoteles?.title || aristoteles?.body || '')} empty="Keine aktuelle Analyse." />
          <Highlight title="X-News" meta={news ? formatBerlin(news.at, 'short') : '—'} body={news ? news.title : ''} empty="Keine aktuelle Meldung." />
        </div>
        <button type="button" className="btn-primary mt-6" onClick={onContinue}>
          Weiter
        </button>
      </div>
    </div>
  )
}
