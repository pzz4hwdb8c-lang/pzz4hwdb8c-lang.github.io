import { useEffect, useState } from 'react'

export function ProgressRing({
  value,
  size = 132,
  stroke = 12,
  label,
}: {
  value: number
  size?: number
  stroke?: number
  label?: string
}) {
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0
  const radius = (size - stroke) / 2
  const circ = 2 * Math.PI * radius
  const [drawn, setDrawn] = useState(0)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) {
      setDrawn(clamped)
      return
    }
    const frame = requestAnimationFrame(() => setDrawn(clamped))
    return () => cancelAnimationFrame(frame)
  }, [clamped])

  return (
    <div className="progress-ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="progress-ring-track" cx={size / 2} cy={size / 2} r={radius} strokeWidth={stroke} fill="none" />
        <circle
          className="progress-ring-value"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - drawn)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="progress-ring-label">
        <span className="num">{Math.round(clamped * 100)}%</span>
      </div>
    </div>
  )
}
