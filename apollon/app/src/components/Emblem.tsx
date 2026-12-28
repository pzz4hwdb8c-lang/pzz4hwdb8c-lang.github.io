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
      <defs>
        <linearGradient id="apollon-icon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5AC8FA" />
          <stop offset="48%" stopColor="#007AFF" />
          <stop offset="100%" stopColor="#5856D6" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="62" height="62" rx="16" fill="url(#apollon-icon)" />
      <rect x="1.5" y="1.5" width="61" height="28" rx="15" fill="rgba(255,255,255,0.18)" />
      <circle cx="32" cy="30" r="8.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M18 42c3.4-8.2 8-12.4 14-12.4S42.6 33.8 46 42" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 14.5v4.2M32 40.5v3.2M20.2 18.4l3 3M43.8 18.4l-3 3M14.8 30h4.2M45 30h4.2" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
