import { useId } from 'react'
import { cx } from '../lib/format'

const SQUIRCLE =
  'M32.00 1.50 L41.79 1.53 L45.06 1.61 L47.44 1.75 L49.37 1.94 L51.01 2.19 L52.44 2.49 L53.71 2.85 L54.85 3.27 L55.87 3.76 L56.80 4.30 L57.64 4.92 L58.40 5.60 L59.08 6.36 L59.70 7.20 L60.24 8.13 L60.73 9.15 L61.15 10.29 L61.51 11.56 L61.81 12.99 L62.06 14.63 L62.25 16.56 L62.39 18.94 L62.47 22.21 L62.50 32.00 L62.47 41.79 L62.39 45.06 L62.25 47.44 L62.06 49.37 L61.81 51.01 L61.51 52.44 L61.15 53.71 L60.73 54.85 L60.24 55.87 L59.70 56.80 L59.08 57.64 L58.40 58.40 L57.64 59.08 L56.80 59.70 L55.87 60.24 L54.85 60.73 L53.71 61.15 L52.44 61.51 L51.01 61.81 L49.37 62.06 L47.44 62.25 L45.06 62.39 L41.79 62.47 L32.00 62.50 L22.21 62.47 L18.94 62.39 L16.56 62.25 L14.63 62.06 L12.99 61.81 L11.56 61.51 L10.29 61.15 L9.15 60.73 L8.13 60.24 L7.20 59.70 L6.36 59.08 L5.60 58.40 L4.92 57.64 L4.30 56.80 L3.76 55.87 L3.27 54.85 L2.85 53.71 L2.49 52.44 L2.19 51.01 L1.94 49.37 L1.75 47.44 L1.61 45.06 L1.53 41.79 L1.50 32.00 L1.53 22.21 L1.61 18.94 L1.75 16.56 L1.94 14.63 L2.19 12.99 L2.49 11.56 L2.85 10.29 L3.27 9.15 L3.76 8.13 L4.30 7.20 L4.92 6.36 L5.60 5.60 L6.36 4.92 L7.20 4.30 L8.13 3.76 L9.15 3.27 L10.29 2.85 L11.56 2.49 L12.99 2.19 L14.63 1.94 L16.56 1.75 L18.94 1.61 L22.21 1.53 L32.00 1.50 Z'

function Mark({ tone }: { tone: 'light' | 'dark' }) {
  const uid = useId().replace(/:/g, '')
  const dark = tone === 'dark'
  return (
    <svg viewBox="0 0 64 64" className={cx('apollon-emblem-svg', dark ? 'is-dark' : 'is-light')} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-base`} x1="0.18" y1="0" x2="0.86" y2="1">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#1B2A4A" />
              <stop offset="52%" stopColor="#0C1428" />
              <stop offset="100%" stopColor="#070B14" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#F8FBFF" />
              <stop offset="48%" stopColor="#D9E6FA" />
              <stop offset="100%" stopColor="#B7C9EA" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor={dark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.78)'} />
          <stop offset="42%" stopColor={dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)'} />
          <stop offset="100%" stopColor="rgba(255,255,255,0)" />
        </linearGradient>
        <radialGradient id={`${uid}-sun`} cx="38%" cy="32%" r="70%">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="38%" stopColor="#9FCBFF" />
              <stop offset="100%" stopColor="#3D7CFF" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="34%" stopColor="#7EB0FF" />
              <stop offset="100%" stopColor="#1F5EFF" />
            </>
          )}
        </radialGradient>
        <linearGradient id={`${uid}-mark`} x1="0.5" y1="0" x2="0.5" y2="1">
          {dark ? (
            <>
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#D5E4FF" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#1A335F" />
              <stop offset="100%" stopColor="#0C1B38" />
            </>
          )}
        </linearGradient>
        <clipPath id={`${uid}-clip`}>
          <path d={SQUIRCLE} />
        </clipPath>
      </defs>
      <path d={SQUIRCLE} fill={`url(#${uid}-base)`} />
      <g clipPath={`url(#${uid}-clip)`}>
        <ellipse cx="32" cy="18" rx="26" ry="16" fill={`url(#${uid}-glass)`} />
        <path d="M8 46.5c8.5 8.8 39.5 8.8 48 0v16H8z" fill={dark ? 'rgba(0,0,0,0.28)' : 'rgba(16,36,74,0.08)'} />
      </g>
      <path d={SQUIRCLE} fill="none" stroke={dark ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.92)'} strokeWidth="1.15" />
      <path d={SQUIRCLE} fill="none" stroke={dark ? 'rgba(120,160,255,0.18)' : 'rgba(40,80,150,0.12)'} strokeWidth="0.6" transform="translate(0.4 0.5)" />
      <path
        fillRule="evenodd"
        d="M32 15.4 47.4 47.6h-6.5L32 27.2 23.1 47.6h-6.5L32 15.4Zm0 14.6 4.55 10.2h-9.1L32 30Z"
        fill={`url(#${uid}-mark)`}
      />
      <circle cx="32" cy="33.55" r="6.35" fill={`url(#${uid}-sun)`} />
      <circle cx="29.9" cy="31.45" r="1.75" fill="rgba(255,255,255,0.58)" />
      <rect x="22.4" y="36.05" width="19.2" height="3.35" rx="1.67" fill={dark ? '#F4F7FF' : '#102444'} />
    </svg>
  )
}

export function Emblem({ size = 56, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={cx('apollon-emblem', className)} style={{ width: size, height: size }} aria-hidden="true">
      <Mark tone="light" />
      <Mark tone="dark" />
    </span>
  )
}
