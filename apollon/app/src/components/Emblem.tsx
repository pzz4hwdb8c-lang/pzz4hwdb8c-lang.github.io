import { cx } from '../lib/format'

export function Emblem({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={cx('shrink-0', className)}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="23.25" fill="none" stroke="#D6B26E" strokeWidth="1" />
      <circle cx="32" cy="32" r="18.5" fill="none" stroke="rgba(232,203,144,0.35)" strokeWidth="0.6" />
      <path d="M14.5 38.5c3.6-11.5 9.2-17.2 17.5-17.2s13.9 5.7 17.5 17.2" fill="none" stroke="#E8CB90" strokeWidth="1.15" />
      <path d="M18 41.2c2.6-7.4 7-11.2 14-11.2s11.4 3.8 14 11.2" fill="none" stroke="rgba(214,178,110,0.45)" strokeWidth="0.7" />
      <circle cx="32" cy="27.2" r="3.1" fill="none" stroke="#D6B26E" strokeWidth="1" />
      <path d="M32 12.5v3.2M32 38.8v2.2M18.2 16.8l2.2 2.2M45.8 16.8l-2.2 2.2M12.8 27.2h3.1M48.1 27.2h3.1" fill="none" stroke="#D6B26E" strokeWidth="1" strokeLinecap="round" />
    </svg>
  )
}
