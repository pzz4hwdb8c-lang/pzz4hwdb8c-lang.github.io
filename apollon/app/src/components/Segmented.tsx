import { useLayoutEffect, useRef, useState } from 'react'
import { cx } from '../lib/format'

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T
  onChange: (value: T) => void
  options: Array<{ id: T; label: string }>
  ariaLabel: string
}) {
  const track = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    const active = node.querySelector<HTMLElement>('[data-on="true"]')
    if (!active) return
    setPill({ left: active.offsetLeft, width: active.offsetWidth })
  }, [value, options])

  return (
    <div ref={track} className="segmented liquid-glass" role="tablist" aria-label={ariaLabel}>
      <span className="segmented-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
      {options.map((option) => {
        const on = option.id === value
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={on}
            data-on={on ? 'true' : 'false'}
            className={cx('segmented-option', on && 'on')}
            onClick={() => onChange(option.id)}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
