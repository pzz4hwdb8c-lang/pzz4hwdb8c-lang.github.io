import { cx } from '../lib/format'
import type { ApollonPhase } from '../lib/apollonMind'

export function SiriOrb({
  size = 44,
  phase = 'bereit',
  active = false,
}: {
  size?: number
  phase?: ApollonPhase
  active?: boolean
}) {
  return (
    <span
      className={cx('siri-orb', active && 'is-active', phase === 'analysiert' && 'is-thinking', phase === 'spricht' && 'is-speaking')}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <span className="siri-orb-aura" />
      <span className="siri-orb-core" />
      <span className="siri-orb-shine" />
    </span>
  )
}
