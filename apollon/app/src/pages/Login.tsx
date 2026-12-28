import { useState, type FormEvent } from 'react'
import { AppearanceSwitch } from '../components/AppearanceSwitch'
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
    <div className="flex min-h-screen flex-col">
      <div className="flex justify-end px-4 pt-4 sm:px-6">
        <AppearanceSwitch />
      </div>
      <div className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="page-enter w-full max-w-[420px]">
          <div className="mb-8 flex flex-col items-center text-center">
            <Emblem size={76} />
            <h1 className="large-title mt-5 text-[34px] leading-none text-ink">Apollon</h1>
            <p className="mt-2 text-[17px] text-mute">Privates Trading Desk</p>
            <div className="mt-4">
              <ModeBadge mode="LIVE" account={DEFAULT_ACCOUNT} />
            </div>
          </div>
          <form onSubmit={submit} className="panel p-5 sm:p-6">
            <h2 className="text-[22px] font-semibold tracking-tight">Anmelden</h2>
            <p className="mt-1 mb-5 text-[15px] text-mute">Zugang für Inhaber und berechtigte Mitglieder.</p>
            <label className="text-[13px] text-mute" htmlFor="username">
              Benutzername
            </label>
            <input id="username" className="field mt-1.5 mb-4" autoComplete="username" placeholder="raheem" value={username} onChange={(event) => setUsername(event.target.value)} />
            <label className="text-[13px] text-mute" htmlFor="password">
              Passwort
            </label>
            <input id="password" type="password" className="field mt-1.5 mb-4" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
            {error && <div className="mb-4 text-[15px] text-loss">{error}</div>}
            <button className="btn-primary" type="submit" disabled={busy}>
              {busy ? 'Prüfe …' : 'Anmelden'}
            </button>
          </form>
        </div>
      </div>
      <footer className="px-6 pb-6 text-center text-[13px] leading-relaxed text-mute">
        Privater Zugang. Konten, Positionen und Nachrichten bleiben hinter der Anmeldung.
        <span className="mt-1 block">Mehrbenutzer-Registrierung und die Anbindung weiterer Broker-Konten sind vorgesehen.</span>
      </footer>
    </div>
  )
}
