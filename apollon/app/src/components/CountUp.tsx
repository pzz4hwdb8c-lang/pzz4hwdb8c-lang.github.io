import { useEffect, useRef, useState } from 'react'

function reduced(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function CountUp({
  value,
  format,
  duration = 900,
  className = '',
}: {
  value: number | null
  format: (value: number) => string
  duration?: number
  className?: string
}) {
  const [shown, setShown] = useState<number | null>(value == null ? null : reduced() ? value : 0)
  const from = useRef(0)
  const latest = useRef(value)

  useEffect(() => {
    if (value == null || Number.isNaN(value)) {
      setShown(null)
      latest.current = value
      return
    }
    const start = latest.current == null || Number.isNaN(latest.current) ? 0 : from.current
    latest.current = value
    if (reduced()) {
      from.current = value
      setShown(value)
      return
    }
    const began = performance.now()
    let frame = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - began) / duration)
      const eased = 1 - (1 - t) ** 4
      const next = start + (value - start) * eased
      from.current = next
      setShown(next)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])

  return <span className={className}>{shown == null ? '—' : format(shown)}</span>
}
