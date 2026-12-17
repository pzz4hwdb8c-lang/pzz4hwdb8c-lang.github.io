import { useMemo, useState } from 'react'
import { Chip, Empty } from '../components/ui'
import { formatBerlin } from '../lib/format'
import { SYMBOLS, buildNews, sentimentTone, symbolLabel, symKey, type DeskData } from '../lib/model'

const SOURCES = [
  { id: 'all', label: 'Alle' },
  { id: 'x', label: 'X' },
  { id: 'platon', label: 'Platon' },
  { id: 'aristoteles', label: 'Aristoteles' },
  { id: 'other', label: 'Weitere' },
] as const

const MOODS = [
  { id: 'all', label: 'Alle' },
  { id: 'pos', label: 'Positiv' },
  { id: 'neg', label: 'Negativ' },
  { id: 'neutral', label: 'Neutral' },
  { id: 'warn', label: 'Warnung' },
] as const

export function News({ data }: { data: DeskData }) {
  const items = useMemo(() => buildNews(data.news, data.entries), [data.news, data.entries])
  const [source, setSource] = useState<(typeof SOURCES)[number]['id']>('all')
  const [symbol, setSymbol] = useState('all')
  const [mood, setMood] = useState<(typeof MOODS)[number]['id']>('all')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const symbols = useMemo(() => {
    const set = new Set<string>(SYMBOLS.map((item) => item.symbol))
    for (const item of items) if (item.symbol) set.add(symKey(item.symbol))
    return [...set].filter(Boolean)
  }, [items])

  const filtered = items.filter((item) => {
    if (source !== 'all' && item.sourceKey !== source) return false
    if (symbol !== 'all' && symKey(item.symbol) !== symbol) return false
    const tone = item.kind === 'warning' ? 'warn' : sentimentTone(item.sentiment)
    if (mood !== 'all' && tone !== mood) return false
    if (!query.trim()) return true
    const blob = `${item.title} ${item.body} ${item.symbol || ''} ${item.sourceLabel}`.toLowerCase()
    return blob.includes(query.trim().toLowerCase())
  })

  return (
    <div className="page-enter space-y-6">
      <section className="reveal max-w-3xl">
        <div className="text-[11px] tracking-[0.16em] text-gold-2 uppercase">X-Intelligence</div>
        <h2 className="font-display mt-2 text-[40px] leading-none tracking-normal">News</h2>
        <p className="mt-3 text-[14.5px] leading-relaxed text-mute">
          Platon und Aristoteles beobachten X fortlaufend auf Forex, Gold und Makro. Dieser Hub bündelt die importierten Meldungen mit den News, Events und Warnungen beider Abteilungen.
        </p>
      </section>

      <div className="panel p-4">
        <div className="flex flex-wrap gap-2">
          {SOURCES.map((item) => (
            <button key={item.id} type="button" className={source === item.id ? 'chip on' : 'chip'} onClick={() => setSource(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <select className="field !h-10 !w-auto" value={symbol} aria-label="Paar" onChange={(event) => setSymbol(event.target.value)}>
            <option value="all">Alle Paare</option>
            {symbols.map((item) => (
              <option key={item} value={item}>{symbolLabel(item)}</option>
            ))}
          </select>
          {MOODS.map((item) => (
            <button key={item.id} type="button" className={mood === item.id ? 'chip on' : 'chip'} onClick={() => setMood(item.id)}>
              {item.label}
            </button>
          ))}
          <input className="field !h-10 min-w-[200px] flex-1" placeholder="Suche in Titel und Text" value={query} aria-label="Suche" onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="mt-3 text-[12px] text-mute">{filtered.length} Meldungen</div>
      </div>

      {filtered.length === 0 ? (
        <div className="panel">
          <Empty title="Keine Meldungen für diesen Filter" hint="Sobald X oder eine Abteilung etwas ablegt, erscheint es hier." />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, index) => {
            const expanded = open === item.id
            const long = item.body.length > 280
            const tone = item.kind === 'warning' ? 'warn' : sentimentTone(item.sentiment)
            return (
              <article key={item.id} className="panel reveal p-5" style={{ animationDelay: `${Math.min(index, 8) * 30}ms` }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="num text-[12px] text-mute">{formatBerlin(item.at, 'full')} MEZ</span>
                  <SourceBadge source={item.sourceKey} label={item.sourceLabel} />
                  {item.symbol && <Chip>{symbolLabel(item.symbol)}</Chip>}
                  {item.sentiment && <Chip tone={tone === 'neutral' ? '' : tone}>{item.sentiment}</Chip>}
                  {item.kind === 'warning' && <Chip tone="warn">Warnung</Chip>}
                  {item.kind === 'event' && <Chip tone="warn">Event</Chip>}
                </div>
                <h3 className="mt-2 text-[16px] font-medium leading-snug">{item.title}</h3>
                {item.body && (
                  <p className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-line text-ink/80">
                    {expanded || !long ? item.body : `${item.body.slice(0, 280)} …`}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-4">
                  {long && (
                    <button type="button" className="text-[12.5px] text-gold-2" onClick={() => setOpen(expanded ? null : item.id)}>
                      {expanded ? 'Weniger' : 'Weiterlesen'}
                    </button>
                  )}
                  {item.url && (
                    <a className="text-[12.5px] text-gold-2 underline-offset-2 hover:underline" href={item.url} target="_blank" rel="noreferrer">
                      Quelle öffnen
                    </a>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function SourceBadge({ source, label }: { source: 'x' | 'platon' | 'aristoteles' | 'other'; label: string }) {
  if (source === 'x') {
    return (
      <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-white/10 bg-white/4 px-2 text-[11px] tracking-wide text-ink">
        <span className="grid h-3.5 w-3.5 place-items-center rounded-[3px] border border-white/20 font-mono text-[10px] leading-none">X</span>
        X
      </span>
    )
  }
  return <Chip tone={source === 'other' ? '' : 'gold'}>{label}</Chip>
}
