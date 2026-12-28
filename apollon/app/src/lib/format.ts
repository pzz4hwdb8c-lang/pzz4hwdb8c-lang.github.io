export function num(value: unknown): number | null {
  if (value == null || value === '') return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = String(value).trim().replace(/\s/g, '').replace('%', '').replace(',', '.')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

export function parseTime(value: unknown): Date | null {
  if (value == null || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'number') {
    const ms = value > 1e12 ? value : value * 1000
    const date = new Date(ms)
    return Number.isNaN(date.getTime()) ? null : date
  }
  const raw = String(value)
    .trim()
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2')
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

export function toUnix(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? Math.floor(value / 1000) : Math.floor(value)
  }
  const date = parseTime(value)
  return date ? Math.floor(date.getTime() / 1000) : null
}

export function berlinDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function berlinClock(date: Date): string {
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(date)
}

type BerlinParts = { weekday: string; minutes: number }

export function berlinParts(date: Date): BerlinParts {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  const hour = Number(pick('hour') || 0)
  const minute = Number(pick('minute') || 0)
  return { weekday: pick('weekday'), minutes: hour * 60 + minute }
}

export function formatBerlin(
  value: unknown,
  mode: 'full' | 'short' | 'time' = 'short',
): string {
  const date = parseTime(value)
  if (!date) return value == null || value === '' ? '—' : String(value)
  const options: Intl.DateTimeFormatOptions = { timeZone: 'Europe/Berlin' }
  if (mode === 'time') {
    options.hour = '2-digit'
    options.minute = '2-digit'
    options.second = '2-digit'
  } else if (mode === 'short') {
    options.day = '2-digit'
    options.month = '2-digit'
    options.hour = '2-digit'
    options.minute = '2-digit'
  } else {
    options.day = '2-digit'
    options.month = '2-digit'
    options.year = 'numeric'
    options.hour = '2-digit'
    options.minute = '2-digit'
  }
  return new Intl.DateTimeFormat('de-DE', options).format(date)
}

export function relative(value: unknown, now: Date): string {
  const date = parseTime(value)
  if (!date) return '—'
  const seconds = Math.max(0, Math.round((now.getTime() - date.getTime()) / 1000))
  if (seconds < 60) return `vor ${seconds} s`
  if (seconds < 3600) return `vor ${Math.round(seconds / 60)} min`
  if (seconds < 86400) return `vor ${Math.round(seconds / 3600)} h`
  return `vor ${Math.round(seconds / 86400)} T`
}

export function eur(value: number | null | undefined, digits = 2, signed = false): string {
  if (value == null || Number.isNaN(value)) return '—'
  const body = Math.abs(value).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : ''
  return `${sign}${body}\u00a0€`
}

export function pct(fraction: number | null | undefined, digits = 1): string {
  if (fraction == null || Number.isNaN(fraction)) return '—'
  const body = (fraction * 100).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  return `${body} %`
}

export function signedPct(percent: number | null | undefined, digits = 2): string {
  if (percent == null || Number.isNaN(percent)) return '—'
  const body = Math.abs(percent).toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
  const sign = percent < 0 ? '−' : percent > 0 ? '+' : ''
  return `${sign}${body} %`
}

export function plain(value: number | null | undefined, digits = 2): string {
  if (value == null || Number.isNaN(value)) return '—'
  return value.toLocaleString('de-DE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function price(value: number | null | undefined, digits = 5): string {
  if (value == null || Number.isNaN(value)) return '—'
  const places = Math.abs(value) >= 1000 ? 2 : Math.abs(value) >= 10 ? Math.min(digits, 3) : digits
  return value.toFixed(places).replace('.', ',')
}

export function priceDigits(symbol: string): number {
  const key = symbol.toUpperCase()
  if (key.includes('XAU') || key.includes('XAG')) return 2
  if (key.includes('JPY')) return 3
  return 5
}

export function displayName(username: string): string {
  const clean = username.trim()
  if (!clean) return 'Gast'
  return clean.charAt(0).toLocaleUpperCase('de-DE') + clean.slice(1)
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

export function asFraction(value: unknown, fallback: number): number {
  const n = num(value)
  if (n == null) return fallback
  return Math.abs(n) > 3 ? n / 100 : n
}

export function firstUrl(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && /^https?:\/\//i.test(value.trim())) return value.trim()
  }
  const blob = values.filter((value): value is string => typeof value === 'string').join('\n')
  const match = blob.match(/https?:\/\/[^\s)]+/i)
  return match ? match[0].replace(/[.,;]+$/, '') : null
}
