import { useState, type ReactNode } from 'react'
import { cx } from '../lib/format'

export function Panel({
  eyebrow,
  title,
  right,
  children,
  className = '',
  bodyClass = 'px-5 pb-5',
  delay = 0,
}: {
  eyebrow?: string
  title?: string
  right?: ReactNode
  children: ReactNode
  className?: string
  bodyClass?: string
  delay?: number
}) {
  return (
    <section className={cx('panel reveal', className)} style={{ animationDelay: `${delay}ms` }}>
      {(eyebrow || title || right) && (
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-4">
          <div className="min-w-0">
            {eyebrow && <div className="text-[13px] font-medium text-mute">{eyebrow}</div>}
            {title && <h2 className="mt-0.5 text-[20px] font-semibold tracking-tight text-ink">{title}</h2>}
          </div>
          {right && <div className="flex flex-wrap items-center justify-end gap-2">{right}</div>}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  )
}

export function Chip({
  children,
  tone = '',
  title,
}: {
  children: ReactNode
  tone?: '' | 'pos' | 'neg' | 'warn' | 'gold' | 'on'
  title?: string
}) {
  return (
    <span className={cx('chip', tone)} title={title}>
      {children}
    </span>
  )
}

export function ModeBadge({
  mode,
  account,
  className = '',
}: {
  mode: string
  account: string
  className?: string
}) {
  const live = mode.trim().toUpperCase() === 'LIVE'
  const label = live ? 'LIVE' : mode.trim().toUpperCase() === 'DEMO' ? 'DEMO' : mode.trim().toUpperCase() || 'LIVE'
  return (
    <span className={cx('chip num', live ? 'live' : 'gold', className)} title={`${label} · Konto ${account}`}>
      {live && <span className="live-dot" aria-hidden="true" />}
      {label} · #{account}
    </span>
  )
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-2 py-10 text-center">
      <div className="mx-auto mb-3 h-10 w-10 rounded-full bg-[var(--fill)]" />
      <div className="text-[17px] font-semibold text-ink">{title}</div>
      {hint && <p className="mx-auto mt-1 max-w-md text-[15px] leading-relaxed text-mute">{hint}</p>}
    </div>
  )
}

export function RichText({ text }: { text: string }) {
  if (!text) return null
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (!list.length) return
    blocks.push(
      <ul key={`ul-${blocks.length}`}>
        {list.map((item, index) => (
          <li key={index}>{inline(item)}</li>
        ))}
      </ul>,
    )
    list = []
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trimEnd()
    const heading = trimmed.match(/^(#{1,3})\s+(.*)$/)
    const item = trimmed.match(/^\s*[-*]\s+(.*)$/) || trimmed.match(/^\s*\d+[.)]\s+(.*)$/)
    if (heading) {
      flush()
      const level = heading[1].length
      const Tag = level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3'
      blocks.push(<Tag key={blocks.length}>{inline(heading[2])}</Tag>)
    } else if (item) {
      list.push(item[1])
    } else if (trimmed.trim()) {
      flush()
      blocks.push(<p key={blocks.length}>{inline(trimmed)}</p>)
    }
  }
  flush()
  return <div className="rich text-[13.5px] leading-relaxed text-ink/85">{blocks}</div>
}

function inline(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    return <span key={index}>{part}</span>
  })
}

export function Meter({
  label,
  value,
  max,
  tone = '',
  caption,
}: {
  label: string
  value: number
  max: number
  tone?: '' | 'pos' | 'neg' | 'warn'
  caption?: string
}) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  const hot = max > 0 && value > max
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="text-ink/85">{label}</span>
        <span className={cx('num', hot ? 'neg' : 'text-ink')}>{caption}</span>
      </div>
      <div className={cx('bar', hot ? 'neg' : tone)}>
        <i style={{ width: `${(ratio * 100).toFixed(1)}%` }} />
      </div>
    </div>
  )
}

export function Disclosure({
  title,
  right,
  children,
  defaultOpen = false,
}: {
  title: ReactNode
  right?: ReactNode
  children: ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-t border-separator first:border-t-0">
      <button type="button" className="flex w-full items-center justify-between gap-3 py-3.5 text-left" onClick={() => setOpen((value) => !value)}>
        <span className="text-[13.5px] font-medium">{title}</span>
        <span className="flex items-center gap-3 text-mute">
          {right}
          <svg width="14" height="14" viewBox="0 0 14 14" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform .25s' }} aria-hidden="true">
            <path d="M3 5l4 4 4-4" stroke="currentColor" fill="none" strokeWidth="1.4" />
          </svg>
        </span>
      </button>
      {open && <div className="pb-4">{children}</div>}
    </div>
  )
}
