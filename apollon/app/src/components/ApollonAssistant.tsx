import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Mic, Send, Volume2, VolumeX, X } from 'lucide-react'
import { SiriOrb } from './SiriOrb'
import { cx } from '../lib/format'
import {
  QUICK_PROMPTS,
  answerQuestion,
  briefing,
  deskFingerprint,
  speakGerman,
  stopSpeaking,
  type ApollonContext,
  type ApollonPhase,
} from '../lib/apollonMind'

type ChatMessage = {
  id: string
  role: 'user' | 'apollon'
  text: string
  streaming?: boolean
}

type SpeechRec = {
  lang: string
  interimResults: boolean
  continuous: boolean
  start: () => void
  stop: () => void
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
}

function speechEngine(): (new () => SpeechRec) | null {
  if (typeof window === 'undefined') return null
  const host = window as Window & {
    SpeechRecognition?: new () => SpeechRec
    webkitSpeechRecognition?: new () => SpeechRec
  }
  return host.SpeechRecognition || host.webkitSpeechRecognition || null
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function ApollonAssistant({ ctx }: { ctx: ApollonContext }) {
  const [open, setOpen] = useState(false)
  const [phase, setPhase] = useState<ApollonPhase>('bereit')
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [voiceOn, setVoiceOn] = useState(() => {
    try {
      return localStorage.getItem('apollon-voice') === 'on'
    } catch {
      return false
    }
  })
  const [listening, setListening] = useState(false)
  const [nudge, setNudge] = useState<string | null>(null)
  const greeted = useRef(false)
  const fingerprint = useRef('')
  const ctxRef = useRef(ctx)
  const listRef = useRef<HTMLDivElement>(null)
  const recognition = useRef<SpeechRec | null>(null)
  const canListen = useMemo(() => Boolean(speechEngine()), [])
  const canSpeak = typeof window !== 'undefined' && Boolean(window.speechSynthesis)
  ctxRef.current = ctx
  const stamp = deskFingerprint(ctx)

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [messages, open])

  useEffect(() => {
    try {
      localStorage.setItem('apollon-voice', voiceOn ? 'on' : 'off')
    } catch {
      /* private mode */
    }
    if (!voiceOn) stopSpeaking()
  }, [voiceOn])

  useEffect(() => {
    if (!ctx.loaded || greeted.current) return
    greeted.current = true
    const text = briefing(ctxRef.current)
    fingerprint.current = deskFingerprint(ctxRef.current)
    setOpen(true)
    void reveal('apollon', text)
  }, [ctx.loaded])

  useEffect(() => {
    if (!ctx.loaded || !greeted.current) return
    if (!fingerprint.current || stamp === fingerprint.current) return
    fingerprint.current = stamp
    const text = `Kurzes Update: ${briefing(ctxRef.current)}`
    if (open) void reveal('apollon', text)
    else setNudge('Neuer Desk-Stand. Tippe, und ich berichte.')
  }, [ctx.loaded, open, stamp])

  useEffect(() => {
    return () => {
      stopSpeaking()
      recognition.current?.stop()
    }
  }, [])

  async function reveal(role: ChatMessage['role'], text: string) {
    const id = crypto.randomUUID()
    const reduce = prefersReducedMotion()
    setPhase(role === 'apollon' ? 'spricht' : 'analysiert')
    setMessages((prev) => [...prev, { id, role, text: reduce ? text : '', streaming: !reduce }])
    if (!reduce) {
      const step = Math.max(1, Math.round(text.length / 90))
      for (let index = step; index < text.length; index += step) {
        await new Promise((resolve) => window.setTimeout(resolve, 16))
        const slice = text.slice(0, index)
        setMessages((prev) => prev.map((item) => (item.id === id ? { ...item, text: slice } : item)))
      }
    }
    setMessages((prev) => prev.map((item) => (item.id === id ? { ...item, text, streaming: false } : item)))
    if (role === 'apollon' && voiceOn) speakGerman(text)
    setPhase('bereit')
  }

  async function ask(raw: string) {
    const question = raw.trim()
    if (!question || phase !== 'bereit') return
    setInput('')
    setNudge(null)
    setOpen(true)
    await reveal('user', question)
    setPhase('analysiert')
    const reply = await answerQuestion(question, ctxRef.current)
    await reveal('apollon', reply)
  }

  function toggleListen() {
    const Ctor = speechEngine()
    if (!Ctor) return
    if (listening) {
      recognition.current?.stop()
      setListening(false)
      return
    }
    const rec = new Ctor()
    rec.lang = 'de-DE'
    rec.interimResults = false
    rec.continuous = false
    rec.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript?.trim()
      if (said) void ask(said)
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recognition.current = rec
    setListening(true)
    rec.start()
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    void ask(input)
  }

  const stateLabel = phase === 'analysiert' ? 'Analysiert' : phase === 'spricht' ? 'Spricht' : 'Bereit'
  const live = phase !== 'bereit' || open

  return (
    <div className={cx('apollon-dock', open && 'is-open', live && 'is-live')}>
      {nudge && !open && (
        <button type="button" className="apollon-nudge liquid-glass" onClick={() => { setNudge(null); setOpen(true); void reveal('apollon', briefing(ctx)) }}>
          {nudge}
        </button>
      )}


      {open && (
        <section className="apollon-chat liquid-glass" role="dialog" aria-label="Apollon Chat" aria-modal="false">
          <header className="apollon-chat-head">
            <SiriOrb size={36} phase={phase} active />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold tracking-tight">Apollon</div>
              <div className="text-[12px] text-mute">{stateLabel} · Live-Desk</div>
            </div>
            {canSpeak && (
              <button
                type="button"
                className="icon-btn"
                title={voiceOn ? 'Vorlesen ausschalten' : 'Vorlesen einschalten'}
                aria-pressed={voiceOn}
                onClick={() => setVoiceOn((value) => !value)}
              >
                {voiceOn ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            )}
            <button type="button" className="icon-btn" title="Chat schließen" onClick={() => { setOpen(false); stopSpeaking() }}>
              <X size={18} />
            </button>
          </header>

          <div className="apollon-banner">
            {ctx.loaded ? briefing(ctx) : 'Ich verbinde mich mit dem Live-Desk …'}
          </div>

          <div ref={listRef} className="apollon-thread">
            {messages.map((message) => (
              <div key={message.id} className={cx('apollon-bubble', message.role === 'user' ? 'from-user' : 'from-apollon')}>
                {message.text}
                {message.streaming && <span className="apollon-caret" />}
              </div>
            ))}
          </div>

          <div className="apollon-chips no-scrollbar">
            {QUICK_PROMPTS.map((prompt) => (
              <button key={prompt} type="button" className="chip" onClick={() => void ask(prompt)} disabled={phase !== 'bereit'}>
                {prompt}
              </button>
            ))}
          </div>

          <form className="apollon-composer" onSubmit={onSubmit}>
            {canListen && (
              <button type="button" className={cx('icon-btn', listening && 'text-gold')} title="Sprechen" aria-pressed={listening} onClick={toggleListen}>
                <Mic size={18} />
              </button>
            )}
            <input
              className="field"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Frag Apollon …"
              aria-label="Frage an Apollon"
            />
            <button type="submit" className="icon-btn apollon-send" title="Senden" disabled={!input.trim() || phase !== 'bereit'}>
              <Send size={18} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={cx('apollon-trigger liquid-glass', live && 'is-live')}
        aria-expanded={open}
        aria-label={open ? 'Apollon Chat schließen' : 'Apollon fragen'}
        onClick={() => {
          if (open) {
            setOpen(false)
            stopSpeaking()
            return
          }
          setNudge(null)
          setOpen(true)
          if (!messages.length) void reveal('apollon', briefing(ctx))
        }}
      >
        <SiriOrb size={34} phase={phase} active={live} />
        <span>Apollon</span>
      </button>
    </div>
  )
}
