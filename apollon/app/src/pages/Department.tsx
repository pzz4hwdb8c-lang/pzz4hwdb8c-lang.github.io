import { useMemo, useState, type FormEvent } from 'react'
import type { Profile } from '../lib/auth'
import { canWrite, normDept } from '../lib/auth'
import { Chip, Disclosure, Empty, Panel, RichText } from '../components/ui'
import { cx, formatBerlin, num, plain, relative } from '../lib/format'
import { supabase } from '../lib/supabase'
import {
  ARISTOTELES_FILTERS,
  COMPOSER_KINDS,
  KIND_LABELS,
  PLATON_FILTERS,
  SYMBOLS,
  analysisChain,
  docBody,
  entriesFor,
  indicatorRows,
  journal,
  symbolLabel,
  toneForKind,
  toneForText,
  tradeKindLabel,
  type DeskData,
  type Row,
} from '../lib/model'

const COPY = {
  platon: {
    role: 'Head of Trading Desk',
    text: 'Entscheidungen, Freigaben, Meldungen, Pläne, die Prüfung der X-Nachrichten und die Lehren aus jedem Trade.',
  },
  aristoteles: {
    role: 'Technischer Marktanalyst',
    text: 'Charts, Setups, Scans, Ranglisten, konkrete Vorschläge und Impulse aus der X-Beobachtung.',
  },
} as const

export function Department({
  dept,
  data,
  now,
  profile,
  onRefresh,
}: {
  dept: 'platon' | 'aristoteles'
  data: DeskData
  now: Date
  profile: Profile
  onRefresh: () => void
}) {
  const copy = COPY[dept]
  const filters = dept === 'platon' ? PLATON_FILTERS : ARISTOTELES_FILTERS
  const [filter, setFilter] = useState('all')
  const kinds = filters.find((item) => item.id === filter)?.kinds ?? null
  const entries = useMemo(() => entriesFor(data.entries, dept, kinds), [data.entries, dept, kinds])
  const docs = data.docs.filter((row) => normDept(row.department) === dept)
  const chain = useMemo(() => analysisChain(data.desk), [data.desk])
  const writer = canWrite(profile, dept)

  return (
    <div className="page-enter space-y-6">
      <section className="panel reveal p-6 md:p-7">
        <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="text-[11px] tracking-[0.16em] text-gold-2 uppercase">{copy.role}</div>
            <h2 className="font-display mt-2 text-[46px] leading-none tracking-normal">{dept === 'platon' ? 'Platon' : 'Aristoteles'}</h2>
            <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-mute">{copy.text}</p>
          </div>
          <div className="grid grid-cols-2 gap-6 text-right">
            <div>
              <div className="text-[11px] tracking-[0.14em] text-mute uppercase">Einträge</div>
              <div className="num mt-1 text-[22px]">{entriesFor(data.entries, dept).length}</div>
            </div>
            <div>
              <div className="text-[11px] tracking-[0.14em] text-mute uppercase">Zuletzt</div>
              <div className="mt-2 text-[13px]">{entries[0] ? relative(entries[0].occurred_at || entries[0].created_at, now) : '—'}</div>
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          {filters.map((item) => (
            <button key={item.id} type="button" className={filter === item.id ? 'chip on' : 'chip'} onClick={() => setFilter(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {writer && (
        <section className="panel px-5">
          <Disclosure title={<span>Neuer Eintrag <span className="font-normal text-mute">({profile.deskRole === 'owner' ? 'Inhaber' : 'Schreibzugang'})</span></span>}>
            <Composer dept={dept} onDone={onRefresh} />
          </Disclosure>
        </section>
      )}

      {dept === 'aristoteles' && <ScanMatrix data={data} />}
      {dept === 'platon' && <PlatonJournal data={data} />}

      <Panel eyebrow="Kette" title="Analyse-Kette" right={<span className="text-[12px] text-mute">DESK</span>} bodyClass={chain.length ? 'overflow-x-auto px-2 pb-3' : 'px-5 pb-5'}>
        {chain.length === 0 ? (
          <Empty title="Noch keine Analyse-Kette" hint="Einträge mit DESK-Kennung erscheinen hier, sobald sie im Desk-Status liegen." />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>ID</th>
                <th>Paar</th>
                <th>Seite</th>
                <th>Status</th>
                <th>Stationen</th>
                <th>Zeit</th>
              </tr>
            </thead>
            <tbody>
              {chain.map((row) => (
                <tr key={row.id}>
                  <td className="num text-gold-2">{row.id}</td>
                  <td>{row.symbol}</td>
                  <td>{row.side}</td>
                  <td>{row.status ? <Chip tone={toneForText(row.status)}>{row.status}</Chip> : '—'}</td>
                  <td className="max-w-[420px] text-[12.5px] text-ink/80">
                    {row.stages.length === 0 ? '—' : row.stages.map((stage) => `${stage.label}${stage.verdict ? `: ${stage.verdict}` : ''}${stage.text ? ` — ${stage.text}` : ''}`).join(' · ')}
                  </td>
                  <td className="num whitespace-nowrap">{formatBerlin(row.updatedAt, 'short')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel eyebrow="Ablage" title="Dokumente">
        {docs.length === 0 ? (
          <Empty title="Keine Dokumente" hint="Abgelegte Notizen dieser Abteilung erscheinen hier." />
        ) : (
          docs.map((doc) => (
            <Disclosure key={String(doc.doc_key || doc.id || doc.title)} title={String(doc.title || doc.doc_key || 'Dokument')} right={<span className="num text-[11px]">{formatBerlin(doc.updated_at, 'short')}</span>}>
              <RichText text={docBody(doc)} />
            </Disclosure>
          ))
        )}
      </Panel>

      <Panel eyebrow="Verlauf" title="Einträge">
        {entries.length === 0 ? (
          <Empty title="Keine Einträge in dieser Ansicht" />
        ) : (
          <div className="space-y-3">
            {entries.map((entry, index) => (
              <EntryCard key={String(entry.id ?? entry.fingerprint ?? index)} entry={entry} />
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}

function EntryCard({ entry }: { entry: Row }) {
  const [open, setOpen] = useState(false)
  const body = String(entry.body || '')
  const long = body.length > 320
  const kind = String(entry.kind || '')
  return (
    <article className="rounded-xl border border-white/7 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-mute">
        <span className="num">{formatBerlin(entry.occurred_at || entry.created_at, 'short')}</span>
        <Chip tone={toneForKind(kind)}>{KIND_LABELS[kind] || kind}</Chip>
        {entry.verdict ? <Chip tone={toneForText(String(entry.verdict))}>{String(entry.verdict)}</Chip> : null}
        {entry.symbol ? <span className="num">{symbolLabel(entry.symbol)}</span> : null}
        {entry.analysis_id ? <span className="num">ID {String(entry.analysis_id)}</span> : null}
        <span className="ml-auto">{String(entry.author || entry.source || '')}</span>
      </div>
      {entry.title ? <h3 className="mt-1.5 text-[14.5px] font-medium">{String(entry.title)}</h3> : null}
      {body && (
        <p className="mt-1 text-[13px] leading-relaxed whitespace-pre-line text-ink/80">
          {open || !long ? body : `${body.slice(0, 320)} …`}
        </p>
      )}
      {long && (
        <button type="button" className="mt-1 text-[12px] text-gold-2" onClick={() => setOpen((value) => !value)}>
          {open ? 'weniger' : 'mehr lesen'}
        </button>
      )}
    </article>
  )
}

function Composer({ dept, onDone }: { dept: 'platon' | 'aristoteles'; onDone: () => void }) {
  const [kind, setKind] = useState(dept === 'platon' ? 'decision' : 'setup')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [symbol, setSymbol] = useState('')
  const [analysisId, setAnalysisId] = useState('')
  const [verdict, setVerdict] = useState('')
  const [state, setState] = useState('')
  const verdicts = dept === 'aristoteles' ? ['', 'LONG', 'SHORT', 'NEUTRAL'] : ['', 'FREIGEGEBEN', 'ABGELEHNT']

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim() && !body.trim()) return
    setState('Speichere …')
    const { data: userData } = await supabase.auth.getUser()
    const author = (userData.user?.app_metadata as { username?: string } | undefined)?.username ?? null
    const { error } = await supabase.from('department_entries').insert({
      department: dept,
      kind,
      title: title.trim() || null,
      body: body.trim() || null,
      symbol: symbol || null,
      analysis_id: analysisId.trim() || null,
      verdict: verdict || null,
      source: 'Desk-Login',
      occurred_at: new Date().toISOString(),
      author,
      fingerprint: crypto.randomUUID(),
    })
    if (error) {
      setState('Nicht gespeichert: keine Schreibrechte für diese Abteilung.')
      return
    }
    setTitle('')
    setBody('')
    setAnalysisId('')
    setVerdict('')
    setState('Gespeichert.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-6">
      <select className="field md:col-span-2" value={kind} onChange={(event) => setKind(event.target.value)} aria-label="Art">
        {COMPOSER_KINDS.map((item) => (
          <option key={item} value={item}>{KIND_LABELS[item]}</option>
        ))}
      </select>
      <select className="field md:col-span-2" value={symbol} onChange={(event) => setSymbol(event.target.value)} aria-label="Paar">
        <option value="">Paar</option>
        {SYMBOLS.map((item) => (
          <option key={item.symbol} value={item.symbol}>{item.display}</option>
        ))}
      </select>
      <select className="field md:col-span-2" value={verdict} onChange={(event) => setVerdict(event.target.value)} aria-label="Urteil">
        {verdicts.map((item) => (
          <option key={item || 'none'} value={item}>{item || 'Urteil'}</option>
        ))}
      </select>
      <input className="field md:col-span-4" placeholder="Titel" value={title} onChange={(event) => setTitle(event.target.value)} />
      <input className="field md:col-span-2" placeholder="Analyse-ID" value={analysisId} onChange={(event) => setAnalysisId(event.target.value)} />
      <textarea className="field md:col-span-6 min-h-28" placeholder="Text" value={body} onChange={(event) => setBody(event.target.value)} />
      <div className="md:col-span-4 self-center text-[12.5px] text-mute">{state}</div>
      <button className="btn-primary md:col-span-2" type="submit">Eintrag sichern</button>
    </form>
  )
}

function ScanMatrix({ data }: { data: DeskData }) {
  return (
    <Panel eyebrow="Matrix" title="Signale je Paar" bodyClass="overflow-x-auto px-2 pb-3">
      <table className="tbl">
        <thead>
          <tr>
            <th>Paar</th>
            <th>M15</th>
            <th>H1</th>
            <th>H4</th>
            <th className="r">RSI 14</th>
            <th className="r">Stand</th>
          </tr>
        </thead>
        <tbody>
          {SYMBOLS.map((item) => {
            const h1 = indicatorRows(data.indicators, item.symbol, 'H1')
            return (
              <tr key={item.symbol}>
                <td className="font-medium">{item.display}</td>
                {['M15', 'H1', 'H4'].map((tf) => {
                  const row = indicatorRows(data.indicators, item.symbol, tf)
                  const signal = String(row?.signal || '')
                  return <td key={tf}>{signal ? <Chip tone={toneForText(signal)}>{signal}</Chip> : <span className="text-mute">—</span>}</td>
                })}
                <td className="r num">{plain(num(h1?.rsi14), 1)}</td>
                <td className="r num">{h1?.candle_time ? formatBerlin(h1.candle_time, 'time') : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </Panel>
  )
}

function PlatonJournal({ data }: { data: DeskData }) {
  const trades = journal(data.trades)
  return (
    <Panel eyebrow="Journal" title="Freigegeben und abgelehnt" bodyClass="overflow-x-auto px-2 pb-3" right={<span className="text-[12px] text-mute">{trades.length} Zeilen</span>}>
      {trades.length === 0 ? (
        <Empty title="Noch keine Trades im Journal" />
      ) : (
        <table className="tbl">
          <thead>
            <tr>
              <th>Zeit</th>
              <th>Paar</th>
              <th>Status</th>
              <th>Aktion</th>
              <th className="r">Ergebnis</th>
              <th className="r">Equity</th>
            </tr>
          </thead>
          <tbody>
            {trades.slice(0, 12).map((trade) => (
              <tr key={trade.id}>
                <td className="num whitespace-nowrap">{trade.when ? formatBerlin(trade.when, 'short') : trade.whenText}</td>
                <td>{trade.pair}</td>
                <td><Chip tone={trade.kind === 'cancelled' ? 'neg' : 'gold'}>{tradeKindLabel(trade.kind)}</Chip></td>
                <td className="max-w-[320px]">{trade.action}{trade.setup ? <span className="block text-[12px] text-mute">{trade.setup}</span> : null}</td>
                <td className={cx('r num', trade.pnl != null && trade.pnl < 0 ? 'neg' : 'pos')}>{trade.pnl == null ? '—' : plain(trade.pnl, 2)}</td>
                <td className="r num">{trade.equityAfter == null ? '—' : plain(trade.equityAfter, 2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}
