import { normDept } from './auth'
import {
  asFraction,
  berlinDay,
  berlinParts,
  eur,
  firstUrl,
  num,
  parseTime,
  plain,
} from './format'

export const BASE_EQUITY = 3
export const TARGET_EQUITY = 50
export const DEFAULT_ACCOUNT = '126008520'
export const MIN_LOT = 0.01

function finiteOr(value: number | null | undefined, fallback: number): number {
  return value != null && Number.isFinite(value) ? value : fallback
}
export const STALE_MS = 20 * 60 * 1000

export const APPROVAL_CHAIN = 'Technik-Setup → News und Entscheidung → Automatische Engine-Limits'

export const SYMBOLS = [
  { symbol: 'AUDUSD', display: 'AUD/USD' },
  { symbol: 'AUDJPY', display: 'AUD/JPY' },
  { symbol: 'AUDCHF', display: 'AUD/CHF' },
  { symbol: 'EURUSD', display: 'EUR/USD' },
  { symbol: 'GBPUSD', display: 'GBP/USD' },
  { symbol: 'USDJPY', display: 'USD/JPY' },
  { symbol: 'XAUUSD', display: 'XAU/USD' },
] as const

export type Row = Record<string, unknown>

export type PageId = 'overview' | 'markets' | 'news' | 'risk' | 'info' | 'more'

export const PAGES: PageId[] = ['overview', 'markets', 'news', 'risk', 'info', 'more']

export function symKey(value: unknown): string {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export function symbolLabel(value: unknown): string {
  const key = symKey(value)
  return SYMBOLS.find((item) => item.symbol === key)?.display || (key ? key : '—')
}

export type DeskData = {
  loaded: boolean
  snapshots: Row[]
  positions: Row[]
  trades: Row[]
  indicators: Row[]
  analyses: Row[]
  news: Row[]
  risk: Row | null
  desk: Record<string, unknown>
  markets: Row[]
  activity: Row[]
  entries: Row[]
  docs: Row[]
  candles: Row[]
}

export const EMPTY_DESK: DeskData = {
  loaded: false,
  snapshots: [],
  positions: [],
  trades: [],
  indicators: [],
  analyses: [],
  news: [],
  risk: null,
  desk: {},
  markets: [],
  activity: [],
  entries: [],
  docs: [],
  candles: [],
}

export type SessionState = {
  open: boolean
  label: string
  sessions: Array<{
    name: string
    startLabel: string
    endLabel: string
    active: boolean
    progress: number
  }>
}

const SESSION_DEFS = [
  { name: 'Asien', start: 0, end: 9 * 60 },
  { name: 'London', start: 9 * 60, end: 18 * 60 },
  { name: 'New York', start: 14 * 60, end: 23 * 60 },
]

function clockLabel(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function forexSession(now: Date): SessionState {
  const { weekday, minutes } = berlinParts(now)
  const open = !(weekday === 'Sat' || (weekday === 'Fri' && minutes >= 23 * 60) || (weekday === 'Sun' && minutes < 23 * 60))
  const sessions = SESSION_DEFS.map((session) => {
    const active = open && minutes >= session.start && minutes < session.end
    const progress = active
      ? (minutes - session.start) / (session.end - session.start)
      : minutes >= session.end
        ? 1
        : 0
    return {
      name: session.name,
      startLabel: clockLabel(session.start),
      endLabel: clockLabel(session.end),
      active,
      progress,
    }
  })
  const activeNames = sessions.filter((session) => session.active).map((session) => session.name)
  const label = !open ? 'Geschlossen' : activeNames.join(' · ') || 'Übergang'
  return { open, label, sessions }
}

export type AccountView = {
  equity: number | null
  balance: number | null
  freeMargin: number | null
  dayPnl: number | null
  dayBaseLabel: string
  baseEquity: number
  targetEquity: number
  totalPnl: number | null
  returnPct: number | null
  progress: number
  remaining: number | null
  checkedAt: Date | null
  stale: boolean
  series: Array<{ t: Date; v: number }>
}

export function accountView(
  snapshots: Row[],
  now: Date,
  targets: { baseEquity?: number; targetEquity?: number } = {},
): AccountView {
  const sorted = [...snapshots].sort(
    (a, b) => (parseTime(b.checked_at)?.getTime() ?? 0) - (parseTime(a.checked_at)?.getTime() ?? 0),
  )
  const last = sorted[0]
  const equity = num(last?.equity)
  const today = berlinDay(now)
  const prior = sorted.find((row) => {
    const time = parseTime(row.checked_at)
    return Boolean(time && berlinDay(time) < today)
  })
  const firstToday = [...sorted].reverse().find((row) => {
    const time = parseTime(row.checked_at)
    return Boolean(time && berlinDay(time) === today)
  })
  const base = prior ? num(prior.equity) : firstToday ? num(firstToday.equity) : null
  const checkedAt = parseTime(last?.checked_at)
  const series = [...sorted]
    .reverse()
    .map((row) => ({ t: parseTime(row.checked_at), v: num(row.equity) }))
    .filter((point): point is { t: Date; v: number } => Boolean(point.t) && point.v != null)
  const baseEquity = finiteOr(targets.baseEquity, BASE_EQUITY)
  const targetEquity = finiteOr(targets.targetEquity, TARGET_EQUITY)
  const totalPnl = equity == null ? null : equity - baseEquity
  const returnPct = totalPnl == null || baseEquity === 0 ? null : (totalPnl / baseEquity) * 100
  const span = targetEquity - baseEquity
  const progress = equity == null || span === 0 ? (equity != null && equity >= targetEquity ? 1 : 0) : Math.max(0, Math.min(1, (equity - baseEquity) / span))
  return {
    equity,
    balance: num(last?.balance),
    freeMargin: num(last?.free_margin ?? last?.margin_free ?? last?.freeMargin),
    dayPnl: equity != null && base != null ? equity - base : null,
    dayBaseLabel: prior ? 'ggü. Vortagesschluss' : firstToday ? 'ggü. erstem Check heute' : '',
    baseEquity,
    targetEquity,
    totalPnl,
    returnPct: returnPct != null && Number.isFinite(returnPct) ? returnPct : null,
    progress: Number.isFinite(progress) ? progress : 0,
    remaining: equity == null ? null : Math.max(0, targetEquity - equity),
    checkedAt,
    stale: !checkedAt || now.getTime() - checkedAt.getTime() > STALE_MS,
    series,
  }
}

export type PositionView = {
  id: string
  symbol: string
  side: string
  long: boolean
  lots: unknown
  entry: number | null
  sl: number | null
  tp: number | null
  tp2: number | null
  pnl: number | null
  checkedAt: unknown
  openedAt: unknown
}

export function latestPositions(rows: Row[]): PositionView[] {
  if (!rows.length) return []
  let max = 0
  for (const row of rows) {
    const time = parseTime(row.checked_at)?.getTime() ?? 0
    if (time > max) max = time
  }
  const pool = max ? rows.filter((row) => (parseTime(row.checked_at)?.getTime() ?? 0) === max) : rows
  const seen = new Map<string, PositionView>()
  pool.forEach((row, index) => {
    const side = String(row.direction || row.side || row.type || '')
    const view: PositionView = {
      id: String(row.ticket ?? row.position_id ?? row.id ?? index),
      symbol: String(row.symbol || ''),
      side,
      long: /LONG|BUY/i.test(side),
      lots: row.lots ?? row.volume ?? null,
      entry: num(row.entry ?? row.open_price ?? row.price_open),
      sl: num(row.sl ?? row.stop_loss),
      tp: num(row.tp ?? row.take_profit),
      tp2: num(row.tp2),
      pnl: num(row.floating_pl ?? row.profit ?? row.pnl),
      checkedAt: row.checked_at,
      openedAt: row.opened_at ?? row.open_time ?? row.checked_at,
    }
    seen.set(view.id, view)
  })
  return [...seen.values()]
}

export type TradeKind = 'cancelled' | 'partial' | 'closed' | 'open' | 'placed' | 'other'

export type TradeView = {
  id: string
  when: Date | null
  whenText: string
  pair: string
  action: string
  setup: string
  pnl: number | null
  r: number | null
  equityAfter: number | null
  lesson: string | null
  kind: TradeKind
  long: boolean
}

const KIND_LABEL: Record<TradeKind, string> = {
  open: 'Offen',
  partial: 'Teilgewinn',
  closed: 'Geschlossen',
  placed: 'Platziert',
  cancelled: 'Storniert',
  other: 'Sonstiges',
}

export function tradeKindLabel(kind: TradeKind): string {
  return KIND_LABEL[kind]
}

export function normalizeTrade(row: Row): TradeView {
  const shifted = typeof row.zeit_berlin === 'string' && row.zeit_berlin.includes('/')
  const pair = shifted ? String(row.zeit_berlin) : String(row.paar || '')
  const action = shifted ? String(row.paar || '') : String(row.richtung || '')
  const setup = shifted ? String(row.richtung || '') : String(row.setup || '')
  const pnl = shifted ? num(row.ergebnis) : num(row.pnl_eur)
  const r = shifted ? num(row.pnl_eur) : num(row.r_multiple)
  const shiftedEquity = num(row.r_multiple)
  const equityAfter = shifted ? (shiftedEquity != null && shiftedEquity > 50 ? shiftedEquity : num(row.equity_nach)) : num(row.equity_nach)
  const whenText = shifted ? String(row.datum || '') : `${row.datum || ''} ${row.zeit_berlin || ''}`.trim()
  const when = parseTime(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(whenText) ? whenText.replace(' ', 'T') + ':00+01:00' : whenText)
  const blob = `${action} ${row.ergebnis || ''}`.toUpperCase()
  const kind: TradeKind = /GELÖSCHT|ENTFERNT|STORNIERT|NIE GEFÜLLT|NICHT GEFÜLLT/.test(blob)
    ? 'cancelled'
    : /TEIL/.test(blob)
      ? 'partial'
      : /GESCHLOSSEN/.test(blob)
        ? 'closed'
        : /GEFÜLLT|OFFEN/.test(blob)
          ? 'open'
          : /PLATZIERT|LIMIT/.test(blob)
            ? 'placed'
            : 'other'
  return {
    id: String(row.id ?? whenText + pair),
    when,
    whenText,
    pair,
    action,
    setup,
    pnl,
    r,
    equityAfter,
    lesson: row.lernpunkt ? String(row.lernpunkt) : null,
    kind,
    long: /LONG|BUY/.test(action.toUpperCase()),
  }
}

export function journal(trades: Row[]): TradeView[] {
  return trades
    .map(normalizeTrade)
    .sort((a, b) => (b.when?.getTime() ?? 0) - (a.when?.getTime() ?? 0))
}

export type DeskRules = {
  baseEquity: number
  targetEquity: number
  minLot: number
  source: string
  note: string | null
  mode: string
  liveUnlocked: boolean
  totalMax: number
  perTradeMax: number
  defaultRisk: number | null
  audMax: number
  dailyLoss: number
  crvMin: number
  pairs: string[]
  accounts: string[]
  maxOpen: number
  killSwitch: boolean
  killReason: string
  approvalChain: string
}

export type RiskView = DeskRules & {
  exposure: {
    total: number
    count: number
    audLong: number
    audShort: number
    perTrade: number
    orders: Row[]
  }
  metrics: Row | null
}

export function normalizeMode(value: unknown): string {
  const text = String(value ?? '').trim().toUpperCase()
  if (text === 'DEMO') return 'DEMO'
  if (!text || text === 'LIVE') return 'LIVE'
  return text
}

export function primaryAccount(accounts: string[]): string {
  return accounts.find(Boolean) || DEFAULT_ACCOUNT
}

export function modeAccountLabel(mode: string, accounts: string[]): string {
  return `${normalizeMode(mode)} · #${primaryAccount(accounts)}`
}

export function capitalNote(rules: Pick<DeskRules, 'accounts' | 'baseEquity' | 'minLot'>): string {
  return `Konto #${primaryAccount(rules.accounts)} · Startkapital ${eur(rules.baseEquity)} · Mindestgröße ${plain(rules.minLot, 2)} Lot. Positionen auf kleinem Kapital brauchen einen festen Stop-Loss und freie Margin, bevor sie eröffnet werden.`
}

function readList(value: unknown, fallback: string[]): string[] {
  if (Array.isArray(value) && value.length) return value.map((item) => symKey(item)).filter(Boolean)
  return fallback
}

function readAccounts(value: unknown, fallback: string[]): string[] {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,;]+/) : typeof value === 'number' ? [value] : []
  const accounts = items.map((item) => String(item).replace(/[^\d]/g, '')).filter(Boolean)
  return accounts.length ? accounts : fallback
}

function asRecord(value: unknown): Row {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : {}
}

function cleanChain(value: unknown): string {
  const text = String(value ?? '').trim()
  if (!text || /pythagoras|herodot|jarvis|grokbot|\bprime\b|\batlas\b|\bpower\b|platon|aristoteles/i.test(text)) return APPROVAL_CHAIN
  return text
}

export function rulesOf(data: DeskData): DeskRules {
  const desk = data.desk ?? {}
  const rulesRoot = asRecord(desk.desk_rules)
  const rules = asRecord(rulesRoot.rules ?? rulesRoot)
  const config = asRecord(rulesRoot.config)
  const status = asRecord(desk.desk_status)
  const risk = data.risk ?? {}
  const settings = asRecord(risk.settings)
  const hard = asRecord(settings.hard_rules)
  const exposure = asRecord(risk.exposure)
  const pick = (...values: unknown[]) => values.find((value) => value !== undefined && value !== null && value !== '')
  const accounts = readAccounts(
    pick(
      hard.allowed_accounts,
      rules.allowed_accounts,
      config.allowed_accounts,
      status.allowed_accounts,
      settings.allowed_accounts,
      risk.allowed_accounts,
      desk.allowed_accounts,
    ),
    [DEFAULT_ACCOUNT],
  )
  const minLot = num(
    pick(
      hard.min_lot,
      hard.minimum_lot,
      hard.min_lot_size,
      rules.min_lot,
      rules.minimum_lot,
      rules.min_lot_size,
      config.min_lot,
      status.min_lot,
      settings.min_lot,
      risk.min_lot,
      desk.min_lot,
    ),
  )
  return {
    baseEquity: finiteOr(
      num(pick(status.base_equity, rules.base_equity, config.base_equity, rulesRoot.base_equity, hard.base_equity, settings.base_equity, risk.base_equity, desk.base_equity)),
      BASE_EQUITY,
    ),
    targetEquity: finiteOr(
      num(pick(status.target_equity, rules.target_equity, config.target_equity, rulesRoot.target_equity, hard.target_equity, settings.target_equity, risk.target_equity, desk.target_equity)),
      TARGET_EQUITY,
    ),
    minLot: minLot != null && minLot > 0 ? minLot : MIN_LOT,
    source: String(pick(hard.source, rules.source, config.source, status.source) ?? 'Risk-Engine'),
    note: (rules.note ?? status.note ?? risk.banner ?? null) as string | null,
    mode: normalizeMode(
      pick(hard.trading_mode, rules.trading_mode, config.trading_mode, settings.trading_mode, status.trading_mode, risk.trading_mode, desk.trading_mode) ?? 'LIVE',
    ),
    liveUnlocked: Boolean(pick(hard.live_unlocked, rules.live_unlocked, config.live_unlocked, settings.live_unlocked, status.live_unlocked) ?? false),
    totalMax: asFraction(pick(hard.total_open_risk_max, rules.total_open_risk_max, status.total_open_risk_max, exposure.budget), 0.6),
    perTradeMax: asFraction(pick(hard.per_trade_hard_max, hard.per_trade_max, rules.per_trade_hard_max, rules.per_trade_max, status.per_trade_max), 0.2),
    defaultRisk: pick(hard.default_risk_budget, rules.default_risk_budget, status.default_risk_budget) == null
      ? null
      : asFraction(pick(hard.default_risk_budget, rules.default_risk_budget, status.default_risk_budget), 0),
    audMax: asFraction(pick(hard.aud_same_direction_max, rules.aud_same_direction_max, status.aud_same_direction_max, exposure.aud_budget_per_direction), 0.3),
    dailyLoss: asFraction(pick(hard.daily_loss_limit_pct, rules.daily_loss_limit_pct, status.daily_loss_limit_pct), 0.4),
    crvMin: num(pick(hard.crv_min, rules.crv_min, status.crv_min)) ?? 2,
    pairs: readList(pick(hard.allowed_symbols, hard.allowed_pairs, rules.allowed_symbols, rules.allowed_pairs, status.allowed_symbols, status.allowed_pairs), SYMBOLS.map((item) => item.symbol)),
    accounts,
    maxOpen: num(pick(hard.max_open_trades, hard.max_open_positions, rules.max_open_trades, rules.max_open_positions, status.max_open_trades)) ?? 3,
    killSwitch: Boolean(settings.kill_switch || risk.kill_switch || status.kill_switch),
    killReason: String(settings.kill_switch_reason || risk.kill_switch_reason || status.kill_switch_reason || ''),
    approvalChain: cleanChain(hard.approval_chain ?? rules.approval_chain ?? status.approval_chain),
  }
}

export function riskView(data: DeskData, positionCount: number): RiskView {
  const rules = rulesOf(data)
  const exposure = asRecord(data.risk?.exposure)
  const orders = Array.isArray(exposure.orders) ? (exposure.orders as Row[]) : []
  const perTrade = orders.reduce((max, order) => Math.max(max, asFraction(order.risk_pct ?? order.risk, 0)), 0)
  return {
    ...rules,
    exposure: {
      total: asFraction(exposure.total_risk_pct, 0),
      count: num(exposure.count) ?? positionCount,
      audLong: asFraction(exposure.aud_long_risk_pct, 0),
      audShort: asFraction(exposure.aud_short_risk_pct, 0),
      perTrade,
      orders,
    },
    metrics: data.desk.desk_metrics == null ? null : asRecord(data.desk.desk_metrics),
  }
}

export type EntryView = Row & { department: string }

export function normalizeEntry(row: Row): EntryView {
  return { ...row, department: normDept(row.department) }
}

export function entriesFor(entries: Row[], department: string, kinds?: string[] | null): EntryView[] {
  return entries
    .map(normalizeEntry)
    .filter((row) => row.department === department && (!kinds || kinds.includes(String(row.kind))))
}

export type ChainRow = {
  id: string
  symbol: string
  side: string
  status: string
  updatedAt: unknown
  stages: Array<{ label: string; verdict: string; text: string; at: unknown }>
}

const STAGE_LABELS: Record<string, string> = {
  technical: 'Technik',
  technik: 'Technik',
  aristoteles: 'Technik',
  atlas: 'Technik',
  news: 'Nachrichten',
  nachrichten: 'Nachrichten',
  platon: 'Entscheidung',
  decision: 'Entscheidung',
  entscheidung: 'Entscheidung',
  risk: 'Risiko',
  risiko: 'Risiko',
  engine: 'Engine',
}

export function analysisChain(desk: Record<string, unknown>): ChainRow[] {
  const raw = desk.desk_analyses
  const list = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Row | undefined)?.analyses)
      ? ((raw as Row).analyses as unknown[])
      : Array.isArray((raw as Row | undefined)?.items)
        ? ((raw as Row).items as unknown[])
        : []
  return list.map((item, index) => {
    const row = (item ?? {}) as Row
    const stages: ChainRow['stages'] = []
    for (const [key, value] of Object.entries(row)) {
      if (!value || typeof value !== 'object' || Array.isArray(value)) continue
      const part = value as Row
      const verdict = String(part.verdict || part.grade || part.decision || part.result || '')
      const text = String(part.summary || part.reason || part.note || part.notes || part.text || '')
      if (!verdict && !text) continue
      stages.push({
        label: STAGE_LABELS[key.toLowerCase()] || key,
        verdict,
        text,
        at: part.at || row.updated_at,
      })
    }
    return {
      id: String(row.analysis_uid || row.id || row.uid || `DESK-${index + 1}`),
      symbol: symbolLabel(row.symbol || row.pair),
      side: String(row.side || row.richtung || '—'),
      status: String(row.status || row.state || ''),
      updatedAt: row.updated_at || row.created_at,
      stages,
    }
  })
}

export type NewsCard = {
  id: string
  at: unknown
  sourceKey: 'x' | 'platon' | 'aristoteles' | 'other'
  sourceLabel: string
  symbol: string | null
  title: string
  body: string
  url: string | null
  sentiment: string | null
  kind: string
}

function splitLead(title: string, body: string): { title: string; body: string } {
  if (title.trim()) return { title: title.trim(), body }
  const lines = body.split('\n').map((line) => line.trim()).filter(Boolean)
  if (!lines.length) return { title: 'Meldung', body: '' }
  return { title: lines[0].slice(0, 220), body: lines.slice(1).join('\n') || (lines[0].length > 220 ? body : '') }
}

function sourceKeyFor(department: string | null, source: string, fromNewsTable: boolean): NewsCard['sourceKey'] {
  const dept = department ? normDept(department) : ''
  const blob = `${source} ${dept}`.toLowerCase()
  if (dept === 'platon' || blob.includes('platon')) return 'platon'
  if (dept === 'aristoteles' || blob.includes('aristoteles')) return 'aristoteles'
  if (fromNewsTable || /twitter|x\.com|(^|\s)x(\s|$)|x-news|x_news/.test(blob)) return 'x'
  if (!dept) return 'x'
  return 'other'
}

export function buildNews(newsRows: Row[], entries: Row[]): NewsCard[] {
  const fromTable = newsRows.map((row, index) => {
    const source = String(row.source || row.author || 'X')
    const sourceKey = sourceKeyFor(null, source, true)
    const lead = splitLead(String(row.title || row.headline || row.subject || ''), String(row.body || row.text || row.content || row.summary || ''))
    return {
      id: `news-${String(row.id ?? index)}`,
      at: row.observed_at || row.published_at || row.created_at,
      sourceKey,
      sourceLabel: sourceKey === 'x' ? 'X' : sourceKey === 'platon' ? 'Entscheidung' : sourceKey === 'aristoteles' ? 'Technik' : source,
      symbol: row.symbol || row.pair || row.instrument ? String(row.symbol || row.pair || row.instrument) : null,
      title: lead.title,
      body: lead.body,
      url: firstUrl(row.url, row.link, row.tweet_url, row.source_url, row.href, lead.body),
      sentiment: row.sentiment || row.relevance || row.bias ? String(row.sentiment || row.relevance || row.bias) : null,
      kind: String(row.kind || 'news'),
    } satisfies NewsCard
  })
  const fromDesk = entries
    .map(normalizeEntry)
    .filter((row) => ['news', 'event', 'warning'].includes(String(row.kind)))
    .map((row, index) => {
      const source = String(row.source || row.author || row.department || '')
      const sourceKey = sourceKeyFor(String(row.department || ''), source, false)
      const lead = splitLead(String(row.title || ''), String(row.body || ''))
      const label = sourceKey === 'platon' ? 'Entscheidung' : sourceKey === 'aristoteles' ? 'Technik' : sourceKey === 'x' ? 'X' : source || 'Weitere'
      return {
        id: `entry-${String(row.id ?? row.fingerprint ?? index)}`,
        at: row.occurred_at || row.created_at,
        sourceKey,
        sourceLabel: label,
        symbol: row.symbol ? String(row.symbol) : null,
        title: lead.title,
        body: lead.body,
        url: firstUrl(row.url, row.link, lead.body),
        sentiment: row.verdict || row.sentiment ? String(row.verdict || row.sentiment) : String(row.kind) === 'warning' ? 'Warnung' : null,
        kind: String(row.kind),
      } satisfies NewsCard
    })
  return [...fromTable, ...fromDesk].sort((a, b) => (parseTime(b.at)?.getTime() ?? 0) - (parseTime(a.at)?.getTime() ?? 0))
}

export function sentimentTone(value: string | null): 'pos' | 'neg' | 'warn' | 'neutral' {
  const text = (value || '').toLowerCase()
  if (!text) return 'neutral'
  if (/warn|event|hoch|high|risk/.test(text)) return 'warn'
  if (/neg|bear|short|verlust|loss|down|rot/.test(text)) return 'neg'
  if (/pos|bull|long|gut|up|grün|approved|ok/.test(text)) return 'pos'
  return 'neutral'
}

export function marketQuote(markets: Row[], symbol: string): Row | null {
  const key = symKey(symbol)
  return markets.find((row) => symKey(row.symbol) === key) ?? null
}

export function indicatorRows(indicators: Row[], symbol: string, tf: string): Row | null {
  const key = symKey(symbol)
  return indicators.find((row) => symKey(row.symbol) === key && String(row.tf || row.timeframe || '').toUpperCase() === tf) ?? null
}

export function activityLine(row: Row): { title: string; detail: string | null } {
  const title = String(row.title || row.message || row.event || row.action || row.kind || row.text || 'Ereignis')
  const detail = row.detail || row.body || row.note
  return { title, detail: detail ? String(detail) : null }
}

export function docBody(row: Row): string {
  return String(row.content || row.body || row.markdown || '')
}

export function readDeskMap(rows: Row[] | null | undefined): Record<string, unknown> {
  const desk: Record<string, unknown> = {}
  for (const row of rows ?? []) {
    const key = String(row.key || '')
    if (!key) continue
    let value = row.payload !== undefined ? row.payload : row.value
    if (typeof value === 'string') {
      try {
        value = JSON.parse(value)
      } catch {
        /* keep string payloads as-is */
      }
    }
    desk[key] = value
  }
  return desk
}

export const KIND_LABELS: Record<string, string> = {
  decision: 'Entscheidung',
  approved: 'Freigegeben',
  rejected: 'Abgelehnt',
  notify: 'Meldung',
  plan: 'Plan',
  lesson: 'Lehre',
  news: 'News',
  warning: 'Warnung',
  note: 'Notiz',
  setup: 'Setup',
  scan: 'Scan',
  ranking: 'Rangliste',
  proposal: 'Vorschlag',
  event: 'Event',
  run: 'Kontrolllauf',
  report: 'Bericht',
  freigabe: 'Freigabe',
  block: 'Block',
  risk: 'Risiko',
}

export const COMPOSER_KINDS = [
  'decision',
  'approved',
  'rejected',
  'notify',
  'plan',
  'lesson',
  'news',
  'warning',
  'note',
  'setup',
  'scan',
  'ranking',
  'proposal',
] as const

export const PLATON_FILTERS: Array<{ id: string; label: string; kinds: string[] | null }> = [
  { id: 'all', label: 'Alle', kinds: null },
  { id: 'decisions', label: 'Entscheidungen', kinds: ['decision'] },
  { id: 'approvals', label: 'Freigaben', kinds: ['approved', 'rejected', 'freigabe'] },
  { id: 'notices', label: 'Meldungen', kinds: ['notify', 'news', 'warning', 'event', 'report'] },
  { id: 'plans', label: 'Pläne & Lehren', kinds: ['plan', 'lesson', 'note'] },
]

export const ARISTOTELES_FILTERS: Array<{ id: string; label: string; kinds: string[] | null }> = [
  { id: 'all', label: 'Alle', kinds: null },
  { id: 'setups', label: 'Setups', kinds: ['setup'] },
  { id: 'scans', label: 'Scans', kinds: ['scan'] },
  { id: 'ranks', label: 'Ranglisten', kinds: ['ranking'] },
  { id: 'proposals', label: 'Vorschläge', kinds: ['proposal'] },
]

export function toneForKind(kind: string): 'pos' | 'neg' | 'warn' | 'gold' | '' {
  if (['approved', 'freigabe'].includes(kind)) return 'pos'
  if (['rejected', 'block', 'warning'].includes(kind)) return kind === 'warning' ? 'warn' : 'neg'
  if (['lesson', 'plan', 'decision'].includes(kind)) return 'gold'
  return ''
}

export function toneForText(value: string): 'pos' | 'neg' | 'warn' | 'gold' | '' {
  const text = value.toUpperCase()
  if (/FREIGABE|FREIGEGEBEN|^OK|LONG|PASS|GEFÜLLT|BULL/.test(text)) return 'pos'
  if (/BLOCK|ABGELEHNT|SHORT|REJECT|VERWORFEN|BEAR/.test(text)) return 'neg'
  if (/WARN|KEIN TRADE|PENDING|NEUTRAL/.test(text)) return 'warn'
  return text ? 'gold' : ''
}
