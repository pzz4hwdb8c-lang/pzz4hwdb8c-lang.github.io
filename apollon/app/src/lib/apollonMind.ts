import { eur, formatBerlin, pct, plain, relative, signedPct } from './format'
import {
  activityLine,
  buildNews,
  entriesFor,
  forexSession,
  journal,
  KIND_LABELS,
  marketQuote,
  primaryAccount,
  SYMBOLS,
  symbolLabel,
  type AccountView,
  type DeskData,
  type PositionView,
  type RiskView,
} from './model'
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase'

export type ApollonPhase = 'bereit' | 'analysiert' | 'spricht'

export type ApollonContext = {
  now: Date
  live: boolean
  loaded: boolean
  name: string
  account: AccountView
  positions: PositionView[]
  risk: RiskView
  data: DeskData
}

export const QUICK_PROMPTS = [
  'Aktueller Stand',
  'Zielpfad',
  'Risiko & Margin',
  'Offene Positionen',
  'News-Lage',
] as const

function money(value: number | null | undefined, signed = false): string {
  return eur(value, 2, signed)
}

function greeting(now: Date): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(now),
  )
  if (hour < 11) return 'Guten Morgen'
  if (hour < 18) return 'Guten Tag'
  return 'Guten Abend'
}

function latestDecision(data: DeskData) {
  return entriesFor(data.entries, 'platon')[0] ?? null
}

function latestAnalysis(data: DeskData) {
  return entriesFor(data.entries, 'aristoteles')[0] ?? null
}

function latestNews(data: DeskData) {
  return buildNews(data.news, data.entries)[0] ?? null
}

function positionLine(position: PositionView): string {
  const side = position.long ? 'Long' : 'Short'
  const lots = position.lots == null || position.lots === '' ? '' : ` · ${String(position.lots)} Lot`
  const pnl = position.pnl == null ? '' : ` · ${money(position.pnl, true)}`
  return `${symbolLabel(position.symbol)} ${side}${lots}${pnl}`
}

function marketSnapshot(data: DeskData): string {
  const bits = SYMBOLS.map((item) => {
    const quote = marketQuote(data.markets, item.symbol)
    const price = quote?.price ?? quote?.bid ?? quote?.last
    if (price == null || price === '') return null
    return `${item.display} ${plain(Number(price), item.symbol.includes('JPY') || item.symbol.includes('XAU') ? 3 : 5)}`
  }).filter(Boolean)
  return bits.length ? bits.slice(0, 4).join(', ') : 'noch keine verzögerten Kurse'
}

export function deskFingerprint(ctx: ApollonContext): string {
  const news = latestNews(ctx.data)
  return [
    ctx.account.equity ?? '',
    ctx.account.balance ?? '',
    ctx.account.freeMargin ?? '',
    ctx.account.dayPnl ?? '',
    ctx.account.checkedAt?.toISOString() ?? '',
    ctx.positions.map((item) => `${item.id}:${item.pnl ?? ''}`).join(','),
    ctx.risk.killSwitch ? '1' : '0',
    ctx.risk.liveUnlocked ? '1' : '0',
    news?.id ?? '',
    ctx.live ? '1' : '0',
  ].join('|')
}

export function briefing(ctx: ApollonContext): string {
  if (!ctx.loaded) {
    return `${greeting(ctx.now)}, ${ctx.name}. Ich lade gerade den aktuellen Desk-Stand von Konto #${primaryAccount(ctx.risk.accounts)}.`
  }
  const session = forexSession(ctx.now)
  const accountNo = primaryAccount(ctx.risk.accounts)
  const equity = ctx.account.equity == null ? 'noch ohne Equity-Wert' : money(ctx.account.equity)
  const day = ctx.account.dayPnl == null ? 'ohne Tagesvergleich' : `Tages-P&L ${money(ctx.account.dayPnl, true)}`
  const goal =
    ctx.account.remaining == null
      ? `Zielpfad ${money(ctx.account.baseEquity)} → ${money(ctx.account.targetEquity)}`
      : ctx.account.remaining === 0
        ? 'Das Ziel von 50,00 € ist erreicht'
        : `noch ${money(ctx.account.remaining)} bis ${money(ctx.account.targetEquity)}`
  const book =
    ctx.positions.length === 0
      ? 'Keine offene Position.'
      : `${ctx.positions.length} offene Position${ctx.positions.length === 1 ? '' : 'en'}: ${ctx.positions.map(positionLine).join('; ')}.`
  const engine = ctx.risk.killSwitch
    ? `Kill-Switch aktiv${ctx.risk.killReason ? ` (${ctx.risk.killReason})` : ''}.`
    : ctx.risk.liveUnlocked
      ? 'Die Engine ist freigeschaltet.'
      : 'Die Engine bleibt gesperrt.'
  const sync = ctx.account.checkedAt
    ? `Letzter Sync ${relative(ctx.account.checkedAt, ctx.now)}.`
    : 'Noch kein Terminal-Sync.'
  const news = latestNews(ctx.data)
  const newsLine = news ? `Neueste Meldung: ${news.title}.` : 'Keine aktuelle News-Meldung.'
  const stale = ctx.account.stale && session.open ? ' Der Sync ist älter als 20 Minuten.' : ''
  return `${greeting(ctx.now)}, ${ctx.name}. Live-Konto #${accountNo} steht bei ${equity}, ${day}. ${goal}. ${book} Freie Margin ${money(ctx.account.freeMargin)}. ${engine} Forex ${session.open ? session.label : 'geschlossen'}. ${sync}${stale} ${newsLine}`
}

function includesAny(text: string, words: string[]): boolean {
  return words.some((word) => text.includes(word))
}

export function answerLocal(question: string, ctx: ApollonContext): string {
  const q = question.trim().toLowerCase()
  if (!q) return briefing(ctx)
  if (!ctx.loaded) return 'Die Live-Daten sind noch nicht vollständig da. Einen Moment, dann berichte ich den aktuellen Stand.'

  if (includesAny(q, ['hallo', 'hi ', 'hey', 'servus', 'moin', 'guten'])) {
    return `${greeting(ctx.now)}. Ich bin Apollon und behalte Konto, Risiko, Märkte und News im Blick. ${briefing(ctx)}`
  }
  if (includesAny(q, ['wer bist', 'was bist', 'hilfe', 'was kannst', 'was machst'])) {
    return 'Ich bin Apollon, die Stimme dieses Desks. Frag mich nach dem aktuellen Stand, dem Zielpfad von 3,00 € auf 50,00 €, Risiko und Margin, offenen Positionen, Märkten, News oder dem letzten Sync. Ich lese nur den Live-Bestand, nichts ist geschätzt.'
  }
  if (includesAny(q, ['aktueller stand', 'status', 'wie steht', 'überblick', 'ueberblick', 'lage', 'stand'])) {
    return briefing(ctx)
  }
  if (includesAny(q, ['ziel', 'zielpfad', 'fortschritt', '50', 'startkapital'])) {
    const progress = pct(ctx.account.progress, 1)
    const remain = ctx.account.remaining == null ? 'unbekannt' : money(ctx.account.remaining)
    return `Zielpfad ${money(ctx.account.baseEquity)} → ${money(ctx.account.targetEquity)}. Aktuelle Equity ${money(ctx.account.equity)}, Gesamt-P&L ${money(ctx.account.totalPnl, true)} (${signedPct(ctx.account.returnPct)}). Fortschritt ${progress}, noch ${remain} bis zum Ziel.`
  }
  if (includesAny(q, ['risiko', 'margin', 'kill', 'engine', 'limit', 'hebel', 'drawdown', 'gesperrt'])) {
    const daily =
      ctx.account.equity && ctx.account.dayPnl != null && ctx.account.dayPnl < 0
        ? Math.abs(ctx.account.dayPnl) / ctx.account.equity
        : 0
    return `Risiko auf Konto #${primaryAccount(ctx.risk.accounts)}: Gesamtrisiko ${pct(ctx.risk.exposure.total, 1)} von max. ${pct(ctx.risk.totalMax, 0)}, je Trade ${pct(ctx.risk.exposure.perTrade, 1)} von max. ${pct(ctx.risk.perTradeMax, 0)}. Offene Trades ${ctx.risk.exposure.count} von ${ctx.risk.maxOpen}. Freie Margin ${money(ctx.account.freeMargin)}, Balance ${money(ctx.account.balance)}. Tagesverlust ${pct(daily, 1)} vom Limit ${pct(ctx.risk.dailyLoss, 0)}. Engine ${ctx.risk.liveUnlocked ? 'freigeschaltet' : 'gesperrt'}, Kill-Switch ${ctx.risk.killSwitch ? 'aktiv' : 'inaktiv'}.`
  }
  if (includesAny(q, ['position', 'offen', 'buch', 'trade', 'journal'])) {
    if (includesAny(q, ['letzte', 'journal', 'geschlossen', 'historie', 'verlauf']) || q.includes('trade')) {
      const trades = journal(ctx.data.trades).slice(0, 4)
      if (!trades.length && !ctx.positions.length) return 'Im Journal und im Buch liegt gerade kein Trade.'
      const open = ctx.positions.length
        ? `Offen: ${ctx.positions.map(positionLine).join('; ')}.`
        : 'Keine offene Position.'
      const recent = trades.length
        ? `Zuletzt im Journal: ${trades.map((trade) => `${trade.pair || 'Paar'} ${trade.action || ''} ${trade.pnl == null ? '' : money(trade.pnl, true)}`.trim()).join(' · ')}.`
        : 'Noch keine Journalzeilen.'
      return `${open} ${recent}`
    }
    if (!ctx.positions.length) return 'Aktuell ist keine Position offen. Das Buch ist leer.'
    return `Offene Positionen (${ctx.positions.length}): ${ctx.positions.map(positionLine).join('; ')}.`
  }
  if (includesAny(q, ['news', 'nachricht', 'meldung', 'x-lage', 'twitter'])) {
    const items = buildNews(ctx.data.news, ctx.data.entries).slice(0, 3)
    if (!items.length) return 'Im News-Hub liegt gerade keine Meldung.'
    return `News-Lage: ${items.map((item) => `${item.title} (${item.sourceLabel}${item.symbol ? `, ${symbolLabel(item.symbol)}` : ''})`).join(' · ')}.`
  }
  if (includesAny(q, ['markt', 'forex', 'session', 'london', 'kurs', 'paar', 'gold', 'chart', 'setup', 'scan', 'rsi'])) {
    const session = forexSession(ctx.now)
    const analysis = latestAnalysis(ctx.data)
    const analysisLine = analysis
      ? ` Letzte Marktanalyse: ${String(analysis.title || analysis.body || KIND_LABELS[String(analysis.kind)] || 'Eintrag')}.`
      : ''
    return `Forex ist ${session.open ? `geöffnet (${session.label})` : 'geschlossen'}. Verzögerte Kurse: ${marketSnapshot(ctx.data)}.${analysisLine}`
  }
  if (includesAny(q, ['entscheid', 'freigabe', 'plan', 'lehre'])) {
    const decision = latestDecision(ctx.data)
    if (!decision) return 'Es liegt noch keine aktuelle Entscheidung im Desk-Bestand.'
    return `Letzte Entscheidung: ${String(decision.title || decision.body || KIND_LABELS[String(decision.kind)] || 'Eintrag')}${decision.verdict ? ` · ${String(decision.verdict)}` : ''}.`
  }
  if (includesAny(q, ['sync', 'aktual', 'wann', 'check', 'terminal'])) {
    return ctx.account.checkedAt
      ? `Letzter Terminal-Übertrag ${formatBerlin(ctx.account.checkedAt, 'full')} (${relative(ctx.account.checkedAt, ctx.now)}). Realtime ist ${ctx.live ? 'verbunden' : 'gerade getrennt, der letzte Stand bleibt sichtbar'}.`
      : 'Es gibt noch keinen Terminal-Sync für dieses Konto.'
  }
  if (includesAny(q, ['equity', 'konto', 'balance', 'kontostand', 'pnl', 'gewinn', 'verlust', 'kapital'])) {
    return `Konto #${primaryAccount(ctx.risk.accounts)}: Equity ${money(ctx.account.equity)}, Balance ${money(ctx.account.balance)}, freie Margin ${money(ctx.account.freeMargin)}. Tages-P&L ${money(ctx.account.dayPnl, true)}, Gesamt-P&L ${money(ctx.account.totalPnl, true)}.`
  }
  if (includesAny(q, ['aktivität', 'aktivitaet', 'protokoll', 'log'])) {
    const row = ctx.data.activity[0]
    if (!row) return 'Im Protokoll steht noch kein Ereignis.'
    const line = activityLine(row)
    return `Letzte Aktivität: ${line.title}${line.detail ? ` — ${line.detail}` : ''} (${formatBerlin(row.occurred_at || row.created_at, 'short')}).`
  }

  const decision = latestDecision(ctx.data)
  const analysis = latestAnalysis(ctx.data)
  const extra = [
    decision ? `Letzte Entscheidung: ${String(decision.title || decision.body || '').slice(0, 140)}` : '',
    analysis ? `Letzte Analyse: ${String(analysis.title || analysis.body || '').slice(0, 140)}` : '',
  ]
    .filter(Boolean)
    .join(' ')
  return `${briefing(ctx)}${extra ? ` ${extra}` : ''} Frag mich gern genauer nach Zielpfad, Risiko, Positionen, Märkten oder News.`
}

const REMOTE_CHAT_ENABLED = false
let remoteReady: boolean | null = null

export async function answerQuestion(question: string, ctx: ApollonContext): Promise<string> {
  const local = answerLocal(question, ctx)
  if (!REMOTE_CHAT_ENABLED || remoteReady === false) return local
  try {
    const snapshot = {
      account: primaryAccount(ctx.risk.accounts),
      equity: ctx.account.equity,
      balance: ctx.account.balance,
      freeMargin: ctx.account.freeMargin,
      dayPnl: ctx.account.dayPnl,
      remaining: ctx.account.remaining,
      positions: ctx.positions.length,
      killSwitch: ctx.risk.killSwitch,
      liveUnlocked: ctx.risk.liveUnlocked,
      checkedAt: ctx.account.checkedAt?.toISOString() ?? null,
    }
    const session = (await supabase.auth.getSession()).data.session
    const response = await fetch(`${SUPABASE_URL}/functions/v1/apollon-chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${session?.access_token || SUPABASE_ANON_KEY}`,
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ question, snapshot, local }),
    })
    if (!response.ok) {
      remoteReady = false
      return local
    }
    remoteReady = true
    const payload: unknown = await response.json()
    const enhanced =
      typeof payload === 'string'
        ? payload
        : payload && typeof payload === 'object' && 'answer' in payload
          ? String((payload as { answer: unknown }).answer)
          : ''
    return enhanced.trim() || local
  } catch {
    remoteReady = false
    return local
  }
}

export function speakGerman(text: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'de-DE'
  utterance.rate = 1.02
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.toLowerCase().startsWith('de'))
  if (voice) utterance.voice = voice
  window.speechSynthesis.speak(utterance)
}

export function stopSpeaking() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return
  window.speechSynthesis.cancel()
}
