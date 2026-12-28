import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { persistAppearance, readAppearance, type Appearance } from '../lib/theme'
import { cx } from '../lib/format'

const OPTIONS: Array<{ id: Appearance; label: string; icon: typeof Sun }> = [
  { id: 'light', label: 'Hell', icon: Sun },
  { id: 'dark', label: 'Dunkel', icon: Moon },
  { id: 'system', label: 'System', icon: Monitor },
]

export function AppearanceSwitch({ compact = false }: { compact?: boolean }) {
  const [value, setValue] = useState<Appearance>(() => (typeof window === 'undefined' ? 'system' : readAppearance()))
  const track = useRef<HTMLDivElement>(null)
  const [pill, setPill] = useState({ left: 0, width: 0 })

  useLayoutEffect(() => {
    const node = track.current
    if (!node) return
    const active = node.querySelector<HTMLElement>('[data-on="true"]')
    if (!active) return
    setPill({ left: active.offsetLeft, width: active.offsetWidth })
  }, [value, compact])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'apollon-appearance') setValue(readAppearance())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  function choose(next: Appearance) {
    setValue(next)
    persistAppearance(next)
    window.dispatchEvent(new Event('apollon-appearance'))
  }

  return (
    <div
      ref={track}
      className={cx('appearance-switch liquid-glass', compact && 'compact')}
      role="radiogroup"
      aria-label="Erscheinungsbild"
    >
      <span className="appearance-pill" style={{ transform: `translateX(${pill.left}px)`, width: pill.width }} />
      {OPTIONS.map((option) => {
        const on = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={on}
            data-on={on ? 'true' : 'false'}
            className={cx('appearance-option', on && 'on')}
            onClick={() => choose(option.id)}
            title={option.label}
          >
            <option.icon size={15} strokeWidth={2} />
            {!compact && <span>{option.label}</span>}
          </button>
        )
      })}
    </div>
  )
}
