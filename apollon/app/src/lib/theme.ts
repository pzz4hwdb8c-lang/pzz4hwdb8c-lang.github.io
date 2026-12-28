export type Appearance = 'light' | 'dark' | 'system'

export const APPEARANCE_KEY = 'apollon-appearance'

export function readAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(APPEARANCE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    /* private mode */
  }
  return 'system'
}

export function resolveAppearance(appearance: Appearance): 'light' | 'dark' {
  if (appearance === 'light' || appearance === 'dark') return appearance
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyAppearance(appearance: Appearance) {
  const resolved = resolveAppearance(appearance)
  const root = document.documentElement
  root.dataset.appearance = appearance
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
  const themeColor = resolved === 'dark' ? '#000000' : '#F2F2F7'
  document.querySelectorAll('meta[name="theme-color"]').forEach((node) => {
    node.setAttribute('content', themeColor)
  })
}

export function persistAppearance(appearance: Appearance) {
  try {
    localStorage.setItem(APPEARANCE_KEY, appearance)
  } catch {
    /* private mode */
  }
  applyAppearance(appearance)
}

export function initAppearance() {
  applyAppearance(readAppearance())
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (readAppearance() === 'system') applyAppearance('system')
  }
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

export function isDarkTheme(): boolean {
  return document.documentElement.dataset.theme === 'dark'
}
