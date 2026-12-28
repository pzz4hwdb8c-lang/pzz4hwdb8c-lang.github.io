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
      <rect x="1" y="1" width="62" height="62" rx="15" fill="#007AFF" />
      <circle cx="32" cy="30" r="8.5" fill="none" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M18 42c3.4-8.2 8-12.4 14-12.4S42.6 33.8 46 42" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
      <path d="M32 14.5v4.2M32 40.5v3.2M20.2 18.4l3 3M43.8 18.4l-3 3M14.8 30h4.2M45 30h4.2" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
