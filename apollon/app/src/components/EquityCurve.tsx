import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { formatBerlin, eur } from '../lib/format'
import type { AccountView } from '../lib/model'

const W = 760
const H = 280
const PAD = 18

export function EquityCurve({ series }: { series: AccountView['series'] }) {
  const rawId = useId().replace(/:/g, '')
  const [hover, setHover] = useState<number | null>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const geometry = useMemo(() => {
    if (series.length < 2) return null
    const values = series.map((point) => point.v)
    const min = Math.min(...values)
    const max = Math.max(...values)
    const span = max - min || 1
    const coords = series.map((point, index) => {
      const x = PAD + (index / (series.length - 1)) * (W - PAD * 2)
      const y = PAD + (1 - (point.v - min) / span) * (H - PAD * 2 - 16)
      return { x, y, point }
    })
    const line = coords.map((coord, index) => `${index ? 'L' : 'M'}${coord.x.toFixed(2)},${coord.y.toFixed(2)}`).join(' ')
    const area = `${line} L${coords[coords.length - 1].x.toFixed(2)},${H - PAD} L${coords[0].x.toFixed(2)},${H - PAD} Z`
    return { line, area, coords, min, max }
  }, [series])

  useEffect(() => {
    const el = pathRef.current
    if (!el || !geometry) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      el.style.transition = 'none'
      el.style.strokeDasharray = 'none'
      el.style.strokeDashoffset = '0'
      return
    }
    const length = el.getTotalLength()
    el.style.transition = 'none'
    el.style.strokeDasharray = `${length}`
    el.style.strokeDashoffset = `${length}`
    const frame = requestAnimationFrame(() => {
      el.style.transition = 'stroke-dashoffset 1.35s cubic-bezier(.2,.7,.2,1)'
      el.style.strokeDashoffset = '0'
    })
    return () => cancelAnimationFrame(frame)
  }, [geometry])

  if (!geometry) {
    return <div className="grid h-[280px] place-items-center text-[13px] text-mute">Noch keine Equity-Kurve. Der Verlauf erscheint mit dem nächsten Konto-Sync.</div>
  }

  const active = hover == null ? geometry.coords[geometry.coords.length - 1] : geometry.coords[hover]

  return (
    <div className="relative">
      <div className="mb-3 flex items-end justify-between gap-4 px-1">
        <div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-mute">Equity</div>
          <div className="num mt-1 text-[22px] text-ink">{eur(active.point.v)}</div>
        </div>
        <div className="text-right text-[12px] text-mute">
          <div className="num">{formatBerlin(active.point.t, 'full')} MEZ</div>
          <div className="num mt-1">
            {eur(geometry.min)} – {eur(geometry.max)}
          </div>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[280px] w-full"
        role="img"
        aria-label="Equity-Kurve"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          const ratio = (event.clientX - rect.left) / rect.width
          const index = Math.max(0, Math.min(geometry.coords.length - 1, Math.round(ratio * (geometry.coords.length - 1))))
          setHover(index)
        }}
      >
        <defs>
          <linearGradient id={`${rawId}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#D6B26E" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#D6B26E" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((step) => (
          <line key={step} x1={PAD} x2={W - PAD} y1={PAD + step * (H - PAD * 2)} y2={PAD + step * (H - PAD * 2)} stroke="rgba(255,255,255,0.05)" />
        ))}
        <path d={geometry.area} fill={`url(#${rawId}-fill)`} />
        <path ref={pathRef} d={geometry.line} fill="none" stroke="#E8CB90" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={active.x} cy={active.y} r="3.4" fill="#08090C" stroke="#E8CB90" strokeWidth="1.4" />
      </svg>
    </div>
  )
}
