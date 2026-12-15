import { AnimatePresence, motion } from 'framer-motion'
import { Keyboard, Mic, MicOff, RotateCcw, Send, Square, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { buildSnapshot, useDash } from '../lib/data'
import { oneDriveSnapshot, useOneDrive } from '../lib/onedrive'
import { useUI } from '../lib/ui'
import { jarvisBus } from '../lib/jarvisBus'
import { pickVoice, setVoicePref, SpeechRec, speechText, useVoicePrefs, useVoices } from '../lib/voice'

type Phase = 'idle' | 'listening' | 'thinking' | 'answering' | 'speaking' | 'done' | 'error'
type Turn = { q: string; a: string }

function Waves({ on, color = '#fb7185', small }: { on: boolean; color?: string; small?: boolean }) {
  const n = small ? 4 : 9, k = small ? 0.45 : 1
  return (
    <div className={`flex items-center ${small ? 'h-6 gap-[3px]' : 'h-10 gap-[5px]'}`}>
      {Array.from({ length: n }).map((_, i) => (
        <motion.span key={i} className={`${small ? 'w-[3px]' : 'w-[5px]'} rounded-full`} style={{ background: color }}
          animate={on ? { height: [8 * k, (18 + ((i * 7) % 22)) * k, 8 * k] } : { height: 6 * k }}
          transition={on ? { repeat: Infinity, duration: 0.7 + (i % 3) * 0.15, delay: i * 0.06, ease: 'easeInOut' } : { duration: 0.2 }} />
      ))}
    </div>
  )
}

export function VoiceAsk({ goSettings, hidden = false }: { goSettings: () => void; hidden?: boolean }) {
  const d = useDash(), od = useOneDrive()
  const prefs = useVoicePrefs()
  const voices = useVoices()
  const { jarvisOpen: open, jarvisAsk, openJarvis, closeJarvis } = useUI()
  const [phase, setPhase] = useState<Phase>('idle')
  const [heard, setHeard] = useState('')
  const [answer, setAnswer] = useState('')
  const [err, setErr] = useState('')
  const [typing, setTyping] = useState(!SpeechRec)
  const [typed, setTyped] = useState('')
  const [history, setHistory] = useState<Turn[]>([])
  const conv = useRef(crypto.randomUUID())
  const rec = useRef<any>(null)
  const abort = useRef<AbortController | null>(null)
  const pending = useRef('')
  const spoken = useRef(0)
  const ready = d.claude.ready
  const name = d.claude.name || 'JARVIS'

  const stopSpeaking = () => { if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); spoken.current = 0 }
  const say = useCallback((text: string, last = false) => {
    const t = speechText(text)
    if (!t || !prefs.speak || typeof speechSynthesis === 'undefined') { if (last && spoken.current === 0) setPhase((p) => (p === 'speaking' || p === 'thinking' || p === 'answering' ? 'done' : p)); return }
    const u = new SpeechSynthesisUtterance(t)
    const v = pickVoice(voices, prefs.lang, prefs.voice)
    if (v) { u.voice = v; u.lang = v.lang } else u.lang = prefs.lang
    u.rate = prefs.rate
    spoken.current++
    u.onstart = () => { setPhase('speaking'); jarvisBus.word() }
    u.onboundary = () => jarvisBus.word()
    u.onend = u.onerror = () => { spoken.current = Math.max(0, spoken.current - 1); if (spoken.current === 0 && !abort.current) setPhase((p) => (p === 'speaking' ? 'done' : p)) }
    speechSynthesis.speak(u)
  }, [prefs, voices])

  const ask = useCallback(async (q: string) => {
    q = q.trim()
    if (!q) { setPhase('idle'); return }
    if (!ready) { setPhase('error'); setErr(`${name} needs a Gemini or Claude key first (Settings → JARVIS).`); return }
    stopSpeaking()
    setHeard(q); setAnswer(''); setErr(''); setPhase('thinking'); pending.current = ''
    const ac = new AbortController(); abort.current = ac
    let full = ''
    let last = Date.now(), timedOut = false
    const watchdog = setInterval(() => { if (Date.now() - last > 100_000) { timedOut = true; ac.abort() } }, 2000)
    const flush = (all: boolean) => {
      const re = /^([\s\S]*?[.!?…:])(\s+|$)/
      for (;;) {
        const m = pending.current.match(re)
        if (!m || (!all && m[2] === '' )) break
        say(m[1]); pending.current = pending.current.slice(m[0].length)
      }
      if (all && pending.current.trim()) { say(pending.current, true); pending.current = '' }
    }
    try {
      const r = await fetch('/api/claude/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ac.signal,
        body: JSON.stringify({ id: conv.current, message: q, voice: true, share: true, snapshot: buildSnapshot(d) + oneDriveSnapshot(od) }) })
      const reader = r.body!.getReader(), dec = new TextDecoder()
      let buf = ''
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        last = Date.now()
        buf += dec.decode(value, { stream: true })
        let nl
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1)
          if (!line) continue
          const ev = JSON.parse(line)
          if (ev.type === 'text') { if (!full) setPhase((p) => (p === 'thinking' ? 'answering' : p)); full += ev.text; pending.current += ev.text; setAnswer(full); flush(false) }
          else if (ev.type === 'refusal' || ev.type === 'error') { setErr(ev.message); setPhase('error') }
        }
      }
      abort.current = null
      flush(true)
      if (full) setHistory((h) => [...h.slice(-4), { q, a: full }])
      if (!prefs.speak || spoken.current === 0) setPhase((p) => (p === 'error' ? p : 'done'))
      else setPhase((p) => (p === 'answering' ? 'speaking' : p))
    } catch (e) {
      abort.current = null
      if (timedOut) { setErr(`${name} fikk ikke svar i tide. Sjekk internett og prøv igjen. Under Settings → Gemini kan du trykke «Test connection» for å se hva som er galt.`); setPhase('error') }
      else if ((e as Error).name !== 'AbortError') { setErr('Mistet kontakten med appen. Er det svarte vinduet fortsatt åpent?'); setPhase('error') }
    } finally { clearInterval(watchdog) }
  }, [d, od, ready, name, say, prefs.speak])

  const listen = useCallback(() => {
    stopSpeaking(); abort.current?.abort(); abort.current = null
    setErr(''); setAnswer(''); setHeard('')
    if (!SpeechRec) { setTyping(true); return }
    try { rec.current?.abort() } catch { /* ignore */ }
    const r = new SpeechRec()
    r.lang = prefs.lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1
    let final = ''
    r.onresult = (e: any) => {
      let interim = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) final += t; else interim += t
      }
      setHeard((final + ' ' + interim).trim())
    }
    r.onerror = (e: any) => {
      const m: Record<string, string> = {
        'not-allowed': 'Microphone access was blocked. Allow the microphone (icon in the address bar) or type instead.',
        'service-not-allowed': 'Speech recognition is blocked on this PC. Type your question instead.',
        'no-speech': 'I didn’t hear anything. Try again, a little closer to the mic.',
        'audio-capture': 'No microphone found. Plug one in or type instead.',
        network: 'Speech recognition needs internet. Type your question instead.',
        'language-not-supported': 'This browser can’t recognise that language. Switch to English in Settings or type instead.',
      }
      if (e.error === 'aborted') return
      setErr(m[e.error] || 'Speech recognition failed: ' + e.error); setPhase('error')
      if (e.error !== 'no-speech') setTyping(true)
    }
    r.onend = () => { rec.current = null; if (final.trim()) ask(final); else setPhase((p) => (p === 'listening' ? 'idle' : p)) }
    rec.current = r
    setPhase('listening')
    r.start()
  }, [prefs.lang, ask])

  const stopAll = () => { try { rec.current?.stop() } catch { /* ignore */ } ; abort.current?.abort(); abort.current = null; stopSpeaking(); setPhase((p) => (p === 'listening' ? p : answer ? 'done' : 'idle')) }
  const close = () => { try { rec.current?.abort() } catch { /* ignore */ } ; abort.current?.abort(); abort.current = null; stopSpeaking(); closeJarvis(); setPhase('idle') }
  const start = () => { openJarvis(); if (ready && !typing && SpeechRec) setTimeout(listen, 150) }
  const reset = () => { conv.current = crypto.randomUUID(); setHistory([]); setHeard(''); setAnswer(''); setErr(''); setPhase('idle') }

  // share the voice state with other views (JARVIS HQ), and let them start/stop/ask
  useEffect(() => { jarvisBus.set({ phase, heard, answer, error: err, typing }) }, [phase, heard, answer, err, typing])
  useEffect(() => {
    const talk = () => {
      if (phase === 'listening') { try { rec.current?.stop() } catch { /* ignore */ } return }
      if (phase === 'thinking' || phase === 'answering' || phase === 'speaking') { stopAll(); return }
      if (!ready) { setErr(`${name} needs a Gemini or Claude key first (Settings → JARVIS).`); setPhase('error'); return }
      if (SpeechRec && !typing) listen(); else setTyping(true)
    }
    const askEv = (e: Event) => { const t = String((e as CustomEvent).detail || ''); if (t.trim()) ask(t) }
    const stopEv = () => stopAll()
    window.addEventListener('jarvis-talk', talk); window.addEventListener('jarvis-ask', askEv); window.addEventListener('jarvis-stop', stopEv)
    return () => { window.removeEventListener('jarvis-talk', talk); window.removeEventListener('jarvis-ask', askEv); window.removeEventListener('jarvis-stop', stopEv) }
  })

  const lastAsk = useRef(0)
  useEffect(() => {
    if (open && jarvisAsk && jarvisAsk.n !== lastAsk.current) { lastAsk.current = jarvisAsk.n; setTyping(true); ask(jarvisAsk.text) }
  }, [open, jarvisAsk, ask])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j' && hidden) { e.preventDefault(); jarvisBus.talk(); return }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') { e.preventDefault(); if (!open) start(); else if (phase === 'listening') rec.current?.stop(); else listen() }
      if (e.key === 'Escape' && open) close()
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  })

  const busy = phase === 'listening' || phase === 'thinking' || phase === 'answering' || phase === 'speaking'
  const status = { idle: typing ? 'Type your question' : 'Press the mic and ask anything', listening: 'Listening…', thinking: `${name} is thinking…`, answering: `${name} is answering…`, speaking: `${name} is speaking`, done: 'Ask a follow-up', error: 'Something went wrong' }[phase]

  if (hidden) return null

  return (
    <>
      <div className="group fixed bottom-[calc(88px+env(safe-area-inset-bottom))] right-4 z-40 flex items-center lg:bottom-6 lg:right-6">
        <span className="pointer-events-none mr-3 translate-x-2 rounded-full border border-white/10 bg-[#14111c]/90 px-3.5 py-1.5 text-[12px] font-medium text-white/85 opacity-0 shadow-xl backdrop-blur-xl transition-all duration-200 group-hover:translate-x-0 group-hover:opacity-100">
          {open ? 'Close' : <>Ask {name} <kbd className="ml-1 rounded bg-white/10 px-1 text-[10px] text-white/50">Ctrl J</kbd></>}
        </span>
        <motion.button onClick={() => (open ? close() : start())} aria-label={`Ask ${name}`}
          initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.6, type: 'spring', stiffness: 260, damping: 18 }}
          whileHover={{ scale: 1.07 }} whileTap={{ scale: 0.93 }}
          className="relative grid h-14 w-14 place-items-center rounded-full shadow-[0_18px_40px_-10px_rgba(244,63,94,.6)]" style={{ background: 'conic-gradient(from 0deg,#fb7185,#a78bfa,#60a5fa,#f472b6,#fb7185)' }}>
          {!open && <motion.span className="absolute inset-0 rounded-full" animate={{ boxShadow: ['0 0 0 0 rgba(251,113,133,.45)', '0 0 0 14px rgba(251,113,133,0)'] }} transition={{ repeat: Infinity, duration: 2.6 }} />}
          <span className="absolute inset-[3px] grid place-items-center rounded-full bg-[#15121d]">{open ? <X size={20} /> : busy ? <Waves on color="#fda4af" small /> : <Mic size={21} className="text-rose-100" />}</span>
        </motion.button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.97 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="glass glass-strong fixed inset-x-3 bottom-[calc(156px+env(safe-area-inset-bottom))] z-40 flex max-h-[calc(100dvh-200px)] flex-col !bg-[#120f18]/[0.97] p-4 sm:p-5 lg:inset-x-auto lg:bottom-[92px] lg:right-6 lg:max-h-[70vh] lg:w-[440px]">
            <div className="flex items-center gap-2">
              <div className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">{name}{ready ? <span className="normal-case tracking-normal text-white/35"> · {d.claude.activeModel}</span> : null}</div>
              <div className="ml-auto flex gap-1">
                <button title={prefs.speak ? 'Mute voice' : 'Read answers aloud'} onClick={() => { setVoicePref('speak', prefs.speak ? '0' : '1'); if (prefs.speak) stopSpeaking() }} className="chip grid h-7 w-7 place-items-center rounded-full hover:bg-white/15">{prefs.speak ? <Volume2 size={13} /> : <VolumeX size={13} />}</button>
                <button title={prefs.lang === 'nb-NO' ? 'Listening for Norwegian – switch to English' : 'Listening for English – switch to Norwegian'} onClick={() => setVoicePref('voiceLang', prefs.lang === 'nb-NO' ? 'en-US' : 'nb-NO')} className="chip h-7 rounded-full px-2.5 text-[11px] font-semibold hover:bg-white/15">{prefs.lang === 'nb-NO' ? 'NO' : 'EN'}</button>
                {history.length > 0 && <button title="New conversation" onClick={reset} className="chip grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"><RotateCcw size={13} /></button>}
                <button title="Close (Esc)" onClick={close} className="chip grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"><X size={13} /></button>
              </div>
            </div>

            {!ready ? (
              <div className="py-6 text-center">
                <div className="text-[15px] font-semibold">{d.google.backend ? `Give ${name} a brain first` : `${name} is offline`}</div>
                <p className="mx-auto mt-2 max-w-[330px] text-[12.5px] leading-relaxed text-white/55">{d.google.backend
                  ? (d.claude.active === 'gemini' ? 'Paste a Gemini key from Google AI Studio in Settings → JARVIS. Or add a Claude key there instead.' : 'Add your Claude API key in Settings → JARVIS, or switch the brain to Gemini.')
                  : 'Start the app with “Start Dashboard.bat”.'}</p>
                {d.google.backend && <button onClick={() => { close(); goSettings() }} className="mt-4 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-zinc-900">Open Settings</button>}
              </div>
            ) : (
              <>
                <div className="mt-4 flex flex-col items-center">
                  <motion.button whileTap={{ scale: 0.92 }} onClick={() => (phase === 'listening' ? rec.current?.stop() : busy ? stopAll() : SpeechRec ? (setTyping(false), listen()) : setTyping(true))}
                    className="relative grid h-20 w-20 place-items-center rounded-full" style={{ background: phase === 'listening' ? 'radial-gradient(circle,#fb7185,#be123c)' : 'conic-gradient(from 0deg,#fb7185,#a78bfa,#60a5fa,#f472b6,#fb7185)' }}>
                    {phase === 'listening' && <motion.span className="absolute inset-0 rounded-full" animate={{ scale: [1, 1.35], opacity: [0.5, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} style={{ background: '#fb7185' }} />}
                    <span className={`relative grid h-[70px] w-[70px] place-items-center rounded-full ${phase === 'listening' ? 'bg-transparent' : 'bg-[#14121f]'}`}>
                      {busy && phase !== 'listening' ? <Square size={22} /> : SpeechRec ? <Mic size={28} /> : <MicOff size={26} className="text-white/50" />}
                    </span>
                  </motion.button>
                  <div className="mt-2 h-10">{(phase === 'listening' || phase === 'speaking') && <Waves on color={phase === 'speaking' ? '#a78bfa' : '#fb7185'} />}</div>
                  <div className="text-[12.5px] font-medium text-white/60">{status}</div>
                </div>

                <div className="scroll-area mt-3 min-h-0 flex-1 overflow-y-auto">
                  {heard && <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-white/12 px-3.5 py-2 text-[13.5px]">{heard}</div>}
                  {(answer || phase === 'thinking') && (
                    <div className="mt-3 rounded-2xl rounded-bl-md bg-gradient-to-br from-violet-500/15 to-rose-500/10 px-3.5 py-2.5 text-[14px] leading-relaxed ring-1 ring-white/10">
                      {answer ? speechText(answer) : <span className="inline-flex gap-1">{[0, 1, 2].map((i) => <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-white/60" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1, delay: i * 0.2 }} />)}</span>}
                    </div>
                  )}
                  {err && <div className="mt-3 rounded-2xl bg-rose-500/12 px-3.5 py-2.5 text-[12.5px] text-rose-200 ring-1 ring-rose-300/20">{err}</div>}
                </div>

                {typing || !SpeechRec ? (
                  <form onSubmit={(e) => { e.preventDefault(); const t = typed; setTyped(''); ask(t) }} className="chip mt-3 flex items-center gap-2 rounded-2xl p-1.5 pl-3.5">
                    <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={`Ask ${name}…`} className="w-full bg-transparent text-[13.5px] outline-none placeholder:text-white/40" />
                    <button disabled={!typed.trim() || phase === 'thinking'} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-zinc-900 disabled:opacity-40"><Send size={14} /></button>
                  </form>
                ) : (
                  <button onClick={() => setTyping(true)} className="mx-auto mt-3 inline-flex items-center gap-1.5 text-[12px] text-white/50 hover:text-white"><Keyboard size={13} />Type instead</button>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
