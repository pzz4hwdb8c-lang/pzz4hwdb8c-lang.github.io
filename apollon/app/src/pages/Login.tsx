import { useState, type FormEvent } from 'react'
import { Emblem } from '../components/Emblem'
import { ModeBadge } from '../components/ui'
import { emailForUsername } from '../lib/auth'
import { DEFAULT_ACCOUNT } from '../lib/model'
import { supabase } from '../lib/supabase'

export function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    sessionStorage.setItem('apollon-recap', 'pending')
    const { error: signError } = await supabase.auth.signInWithPassword({
      email: emailForUsername(username),
      password,
    })
    setBusy(false)
    if (signError) {
      sessionStorage.removeItem('apollon-recap')
      setError('Anmeldung fehlgeschlagen. Benutzername oder Passwort prüfen.')
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(214,178,110,0.14),transparent_68%)]" />
      <div className="relative flex flex-1 items-center justify-center px-5 py-16">
        <div className="w-full max-w-[440px]">
          <div className="mb-9 flex flex-col items-center text-center">
            <Emblem size={72} />
            <div className="display mt-5 text-[46px] leading-none text-ink">APOLLON</div>
            <div className="mt-3 text-[12px] tracking-[0.22em] text-mute uppercase">Private Trading Desk</div>
            <div className="mt-4">
              <ModeBadge mode="LIVE" account={DEFAULT_ACCOUNT} />
            </div>
          </div>
          <form onSubmit={submit} className="sweep panel p-7 sm:p-8">
            <h1 className="font-display text-[34px] leading-none tracking-normal">Anmelden</h1>
            <p className="mt-2 mb-7 text-[13.5px] text-mute">Zugang für Inhaber und berechtigte Mitglieder des Desks.</p>
            <label className="text-[11px] tracking-[0.16em] text-mute uppercase" htmlFor="username">
              Benutzername
            </label>
            <input id="username" className="field mt-2 mb-5" autoComplete="username" placeholder="raheem" value={username} onChange={(event) => setUsername(event.target.value)} />
            <label className="text-[11px] tracking-[0.16em] text-mute uppercase" htmlFor="password">
              Passwort
            </label>
            <input id="password" type="password" className="field mt-2 mb-5" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            {error && <div className="mb-4 text-[13px] text-loss">{error}</div>}
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? 'Prüfe …' : 'Anmelden'}
            </button>
          </form>
        </div>
      </div>
      <footer className="px-6 pb-8 text-center text-[12px] leading-relaxed text-mute">
        Privater Zugang. Konten, Positionen und Nachrichten bleiben hinter der Anmeldung.
        <span className="mt-1 block">Mehrbenutzer-Registrierung und die Anbindung weiterer Broker-Konten sind vorgesehen.</span>
      </footer>
    </div>
  )
}
