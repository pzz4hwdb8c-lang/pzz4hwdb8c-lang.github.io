import type { Session } from '@supabase/supabase-js'

export const AUTH_DOMAIN = 'jarvis-desk.local'

const ALIASES: Record<string, string> = { prime: 'platon', atlas: 'aristoteles' }

export function emailForUsername(input: string): string {
  const trimmed = input.trim().toLowerCase()
  if (trimmed.includes('@')) return trimmed
  const name = ALIASES[trimmed] || trimmed
  if (/^[a-z]{2,32}$/.test(name)) return `${name}@${AUTH_DOMAIN}`
  return `raheem@${AUTH_DOMAIN}`
}

export type DeskRole = 'owner' | 'member'

export type Profile = {
  username: string
  deskRole: DeskRole
  department: string | null
}

export function normDept(value: unknown): string {
  const name = String(value ?? '').trim().toLowerCase()
  if (name === 'prime') return 'platon'
  if (name === 'atlas') return 'aristoteles'
  return name
}

export function profileFromSession(session: Session): Profile {
  const meta = (session.user.app_metadata ?? {}) as Record<string, unknown>
  const emailName = (session.user.email ?? '').split('@')[0] ?? ''
  const username = String(meta.username || emailName || 'mitglied')
  const deskRole: DeskRole = meta.desk_role === 'owner' ? 'owner' : 'member'
  const department = meta.department ? normDept(meta.department) : null
  return { username, deskRole, department }
}

export function canWrite(profile: Profile, department: string): boolean {
  return profile.deskRole === 'owner' || profile.department === department
}
