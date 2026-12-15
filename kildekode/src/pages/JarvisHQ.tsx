import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Keyboard, Mic, Send, Settings as Cog, Square } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { JarvisSphere } from '../components/JarvisSphere'
import { HudRings } from '../components/HudRings'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { Starfield } from '../components/Starfield'
import { Sparkline } from '../components/Sparkline'
import { useNow } from '../components/Clock'
import { useDash } from '../lib/data'
import { compact, fmt, isoDay, marketOpen, tzParts } from '../lib/format'
import { jarvisBus, useJarvis } from '../lib/jarvisBus'
import { SpeechRec, useVoicePrefs } from '../lib/voice'

const GOLD = '#ffb45a'
// answers are shown as plain text: drop Markdown marks and table pipes
const plain = (t: string) => t.replace(/\*\*|__|`/g, '').replace(/(^|\s)[*_](\S[^*_]*)[*_]/g, '$1$2').replace(/^\s*\|?\s*:?-{3,}.*$/gm, '').replace(/\s*\|\s*/g, ' · ').replace(/^#+\s*/gm, '').replace(/( · ){2,}/g, ' · ')

function Panel({ title, children, delay = 0, className = '' }: { title: string; children: ReactNode; delay?: number; className?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className={`hud relative rounded-[18px] border border-[#ffb45a]/[0.16] bg-[#120b06]/45 p-4 backdrop-blur-md ${className}`}>
      <span className="absolute left-3 top-0 h-px w-10 bg-gradient-to-r from-[#ffb45a] to-transparent" />
      <span className="absolute bottom-0 right-3 h-px w-10 bg-gradient-to-l from-[#ffb45a]/70 to-transparent" />
      <span className="absolute -left-px top-4 h-6 w-px bg-[#ffb45a]/60" />
      <span className="absolute -right-px bottom-4 h-6 w-px bg-[#ffb45a]/40" />
      <span className="hud-scan pointer-events-none absolute inset-0 overflow-hidden rounded-[18px]"><span /></span>
      <div className="mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.28em] text-[#ffb45a]/70">{title}</div>
      {children}
    </motion.div>
  )
}

function Clock() {
  const now = useNow(1000)
  const o = tzParts('Europe/Oslo', now), n = tzParts('America/New_York', now)
  const p2 = (x: number) => String(x).padStart(2, '0')
  return (
    <div className="text-right">
      <div className="font-mono text-[40px] font-light leading-none tracking-tight text-[#ffe2b8] [text-shadow:0_0_24px_rgba(255,160,60,.45)] lg:text-[52px]">
        {p2(o.h)}:{p2(o.m)}<span className="text-[0.45em] text-[#ffb45a]/70">:{p2(now.getSeconds())}</span>
      </div>
      <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.2em] text-white/50">{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })} · Oslo</div>
      <div className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.2em] text-white/35">New York {p2(n.h)}:{p2(n.m)}</div>
    </div>
  )
}

type Log = { id: number; t: string; text: string; hot?: boolean }
function useSystemLog() {
  const d = useDash(), j = useJarvis(), prefs = useVoicePrefs()
  const [log, setLog] = useState<Log[]>([])
  const n = useRef(0)
  const add = (text: string, hot = false) => {
    const now = new Date(), t = now.toTimeString().slice(0, 8)
    setLog((l) => [...l.slice(-5), { id: ++n.current, t, text, hot }])
  }
  // boot sequence (once, after the dashboard data has loaded)
  const booted = useRef(false)
  useEffect(() => {
    if (d.loading || booted.current) return
    booted.current = true
    const lines = [
      'Core systems online',
      `Voice interface · ${prefs.lang === 'nb-NO' ? 'Norwegian' : 'English'}`,
      d.claude.ready ? `Neural link · ${d.claude.activeModel}` : 'Neural link · no key (Settings)',
      `YouTube feed · ${d.yt.live ? 'live' : 'demo'}`,
      `Comms · ${d.mail.unread} unread`,
    ]
    lines.forEach((l, i) => setTimeout(() => add(l, i === 0), 500 + i * 380))
  }, [d.loading]) // eslint-disable-line react-hooks/exhaustive-deps
  const prev = useRef(j.phase)
  useEffect(() => {
    if (prev.current === j.phase) return
    prev.current = j.phase
    const m: Record<string, string> = { listening: 'Audio input open', thinking: 'Query received · processing', answering: 'Response streaming', speaking: 'Voice output', done: 'Response delivered', error: 'Fault · see message' }
    if (m[j.phase]) add(m[j.phase], j.phase === 'error')
  }, [j.phase]) // eslint-disable-line react-hooks/exhaustive-deps
  return log
}

function Boot() {
  const [show, setShow] = useState(true)
  useEffect(() => { const t = setTimeout(() => setShow(false), 2300); return () => clearTimeout(t) }, [])
  return (
    <AnimatePresence>
      {show && (
        <motion.div exit={{ opacity: 0 }} transition={{ duration: 0.6 }} className="pointer-events-none absolute inset-x-0 bottom-[30%] z-10 flex justify-center lg:bottom-[24%]">
          <div className="text-center">
            <motion.div initial={{ opacity: 0, letterSpacing: '0.2em' }} animate={{ opacity: 1, letterSpacing: '0.6em' }} transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
              className="font-mono text-[12px] uppercase text-[#ffcf94] [text-shadow:0_0_14px_rgba(255,160,60,.8)]">Initializing</motion.div>
            <div className="mx-auto mt-3 h-px w-48 overflow-hidden bg-[#ffb45a]/15">
              <motion.div initial={{ x: '-100%' }} animate={{ x: '0%' }} transition={{ duration: 1.9, ease: 'easeInOut' }} className="h-full w-full bg-gradient-to-r from-transparent via-[#ffd29a] to-[#ffb45a]" />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const STATUS: Record<string, string> = { idle: 'Standing by', done: 'Standing by', listening: 'Listening', thinking: 'Processing', answering: 'Responding', speaking: 'Speaking', error: 'Attention' }

export function JarvisHQ({ back, goSettings }: { back: () => void; goSettings: () => void }) {
  const d = useDash(), j = useJarvis()
  const name = (d.claude.name || 'JARVIS').toUpperCase()
  const [typing, setTyping] = useState(!SpeechRec)
  const [q, setQ] = useState('')
  const busy = j.phase === 'listening' || j.phase === 'thinking' || j.phase === 'answering' || j.phase === 'speaking'
  const today = isoDay(new Date())
  const next = d.events.filter((e) => e.day >= today).slice(0, 4)
  const nyse = marketOpen('America/New_York', 570, 960)
  const stocks = d.stocks.list.slice(0, 5)
  const log = useSystemLog()

  useEffect(() => { if (j.typing) setTyping(true) }, [j.typing])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) { e.preventDefault(); jarvisBus.talk() }
      if (e.key === 'Escape') { if (busy) jarvisBus.stop(); else back() }
    }
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k)
  }, [busy, back])

  const send = (e: React.FormEvent) => { e.preventDefault(); if (q.trim()) { jarvisBus.ask(q); setQ('') } }

  return (
    <div className="fixed inset-0 z-30 overflow-hidden text-white">
      <Starfield />

      {/* the sphere, with the HUD rings drawn on top at the same size */}
      <div className="absolute inset-x-0 top-[9%] h-[60%] lg:top-[-2%] lg:h-[77%]">
        <JarvisSphere onClick={() => jarvisBus.talk()} />
        <HudRings className="absolute inset-0 h-full w-full" />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,rgba(0,0,0,.55)_100%)]" />
      <Boot />

      {/* top bar */}
      <div className="absolute inset-x-0 top-0 flex items-start gap-3 p-4 pt-[max(16px,env(safe-area-inset-top))] lg:p-7">
        <div>
          <button onClick={back} className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[12px] text-white/70 backdrop-blur hover:bg-white/10 hover:text-white">
            <ArrowLeft size={14} />Dashboard
          </button>
          <div className="font-mono text-[22px] font-semibold tracking-[0.42em] text-[#ffd9a3] [text-shadow:0_0_18px_rgba(255,160,60,.55)] lg:text-[26px]">{name.split('').join('.')}.</div>
          <div className="mt-1.5 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.24em] text-white/50">
            <span className={`h-1.5 w-1.5 rounded-full ${d.claude.ready ? 'bg-[#ffb45a] shadow-[0_0_10px_#ffb45a]' : 'bg-white/30'}`} />
            {d.claude.ready ? `Online · ${d.claude.activeModel}` : 'Offline · no key'}
          </div>
        </div>
        <div className="ml-auto flex items-start gap-3">
          <div className="hidden sm:block"><Clock /></div>
          <button onClick={goSettings} title="Settings" className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/60 backdrop-blur hover:text-white"><Cog size={16} /></button>
        </div>
      </div>

      {/* side panels (large screens) */}
      <div className="absolute left-7 top-1/2 hidden w-[270px] -translate-y-1/2 space-y-4 lg:block">
        <Panel title="Channel · Bet You Can't" delay={0.2}>
          <div className="flex items-end justify-between">
            <div>
              <div className="font-mono text-[30px] font-light leading-none text-[#ffe2b8] [text-shadow:0_0_18px_rgba(255,160,60,.35)]"><AnimatedNumber value={d.yt.subs ?? 0} format={(n) => fmt(Math.round(n))} /></div>
              <div className="mt-1 text-[11px] text-white/45">subscribers{!d.yt.live && ' · demo'}</div>
            </div>
            {d.yt.change.subs != null && <div className="font-mono text-[12px] text-[#ffb45a]">{d.yt.change.subs >= 0 ? '▲' : '▼'} {fmt(Math.abs(d.yt.change.subs), 1)}%</div>}
          </div>
          <div className="mt-3"><Sparkline data={d.yt.daily.map((x) => x.views)} width={240} height={40} color={GOLD} /></div>
          <div className="mt-1 flex justify-between font-mono text-[11px] text-white/50"><span>{compact(d.yt.views28)} views · 28d</span><span>{fmt(d.yt.watchHours28)} h</span></div>
        </Panel>
        <Panel title="Comms" delay={0.3}>
          <div className="font-mono text-[26px] font-light leading-none text-[#ffe2b8]"><AnimatedNumber value={d.mail.unread} format={(n) => String(Math.round(n))} /><span className="ml-2 text-[11px] tracking-normal text-white/45">unread{!d.mail.live && ' · demo'}</span></div>
          <div className="mt-2.5 space-y-1.5">
            {d.mail.list.slice(0, 3).map((m) => (
              <div key={m.id} className="truncate text-[12px] text-white/70"><span className="text-[#ffb45a]/80">{m.from}</span> · {m.subject}</div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="absolute bottom-7 left-7 hidden w-[270px] xl:block">
        <div className="mb-1.5 font-mono text-[9.5px] uppercase tracking-[0.3em] text-[#ffb45a]/55">System log</div>
        <div className="space-y-0.5 font-mono text-[10.5px]">
          <AnimatePresence initial={false}>
            {log.map((l) => (
              <motion.div key={l.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex gap-2.5">
                <span className="text-white/30">{l.t}</span><span className={l.hot ? 'text-[#ffd29a]' : 'text-white/55'}>{l.text}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <div className="absolute right-7 top-1/2 hidden w-[270px] -translate-y-1/2 space-y-4 lg:block">
        <Panel title="Schedule" delay={0.25}>
          {next.length ? next.map((e) => (
            <div key={e.id} className="flex gap-3 py-1 text-[12px]">
              <span className="w-[74px] shrink-0 font-mono text-[#ffb45a]/80">{e.day === today ? 'Today' : new Date(e.day + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{e.time ? ' ' + e.time : ''}</span>
              <span className="truncate text-white/75">{e.title}</span>
            </div>
          )) : <div className="text-[12px] text-white/45">Nothing planned.</div>}
        </Panel>
        <Panel title={`Markets · NYSE ${nyse ? 'open' : 'closed'}`} delay={0.35}>
          {stocks.map((s) => (
            <div key={s.symbol} className="flex items-center gap-3 py-1 font-mono text-[12px]">
              <span className="w-14 text-white/80">{s.symbol.replace('.OL', '')}</span>
              <span className="ml-auto text-white/60">{fmt(s.price, 2)}</span>
              <span className={`w-16 text-right ${s.changePct >= 0 ? 'text-[#ffc677]' : 'text-rose-300/90'}`}>{s.changePct >= 0 ? '+' : ''}{fmt(s.changePct, 2)}%</span>
            </div>
          ))}
          {!d.stocks.live && <div className="mt-1 text-[10.5px] text-white/35">demo prices</div>}
        </Panel>
      </div>

      {/* mobile quick stats */}
      <div className="absolute inset-x-4 top-[68%] grid grid-cols-3 gap-2 lg:hidden">
        {[
          ['Subs', fmt(d.yt.subs ?? 0)],
          ['Views 28d', compact(d.yt.views28)],
          ['Unread', String(d.mail.unread)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-2xl border border-[#ffb45a]/15 bg-[#120b06]/50 px-3 py-2 text-center backdrop-blur">
            <div className="font-mono text-[17px] text-[#ffe2b8]">{v}</div>
            <div className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-white/45">{k}</div>
          </div>
        ))}
      </div>

      {/* captions + controls */}
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-4 pb-[max(20px,env(safe-area-inset-bottom))] lg:pb-8">
        <div className="mb-3 min-h-[64px] w-full max-w-[680px] text-center">
          <AnimatePresence mode="wait">
            <motion.div key={j.phase + (j.error ? 'e' : '')} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
              className="inline-flex items-center gap-2.5 font-mono text-[10.5px] uppercase tracking-[0.3em] text-[#ffcf94]"><span className={`h-1.5 w-1.5 rounded-full ${busy ? 'animate-pulse bg-[#ffe2b8] shadow-[0_0_10px_#ffd29a]' : 'bg-[#ffb45a]/70'}`} />{STATUS[j.phase]}{j.phase === 'thinking' && '…'}</motion.div>
          </AnimatePresence>
          <div className="mx-auto mt-1.5 h-px w-40 overflow-hidden bg-[#ffb45a]/10"><div className={`hud-bar h-full w-1/3 bg-gradient-to-r from-transparent via-[#ffd29a] to-transparent ${busy ? 'hud-bar-fast' : ''}`} /></div>
          {j.heard && <div className="mt-2 text-[13px] text-white/50">“{j.heard}”</div>}
          {j.error ? <div className="mt-1.5 text-[13.5px] text-rose-200">{j.error}{!d.claude.ready && <> <button onClick={goSettings} className="underline">Open Settings</button></>}</div>
            : j.answer ? <div className="scroll-area mx-auto mt-1.5 max-h-[22vh] overflow-y-auto text-[15px] leading-relaxed text-[#fff1dc] [text-shadow:0_1px_12px_#000,0_0_2px_#000] lg:text-[16px]">{plain(j.answer)}</div>
            : !j.heard && <div className="mt-2 text-[13px] text-white/40">{SpeechRec ? 'Tap the sphere or the mic and talk' : 'Type a question below'}{SpeechRec && <span className="hidden lg:inline"> · Space to talk</span>}</div>}
        </div>
        <div className="flex w-full max-w-[560px] items-center gap-2.5">
          {typing ? (
            <form onSubmit={send} className="flex min-w-0 flex-1 items-center gap-2 rounded-full border border-[#ffb45a]/25 bg-black/40 py-1.5 pl-4 pr-1.5 backdrop-blur-md">
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Ask ${d.claude.name || 'JARVIS'}…`} className="min-w-0 flex-1 bg-transparent text-[14px] text-white outline-none placeholder:text-white/35" />
              <button disabled={!q.trim()} className="grid h-9 w-9 place-items-center rounded-full bg-[#ffb45a] text-black disabled:opacity-40"><Send size={15} /></button>
            </form>
          ) : <div className="flex-1" />}
          <motion.button whileTap={{ scale: 0.92 }} onClick={() => jarvisBus.talk()} aria-label={busy ? 'Stop' : 'Talk'}
            className="relative grid h-14 w-14 shrink-0 place-items-center rounded-full border border-[#ffb45a]/50 bg-[radial-gradient(circle_at_35%_30%,#ffd9a3,#ff8a2a_55%,#8a3300)] text-[#2a1200] shadow-[0_0_40px_-6px_rgba(255,150,50,.8)]">
            {j.phase === 'listening' && <motion.span className="absolute inset-0 rounded-full" animate={{ boxShadow: ['0 0 0 0 rgba(255,180,90,.5)', '0 0 0 18px rgba(255,180,90,0)'] }} transition={{ repeat: Infinity, duration: 1.4 }} />}
            {busy ? <Square size={18} fill="currentColor" /> : <Mic size={22} />}
          </motion.button>
          {SpeechRec && (
            <button onClick={() => setTyping(!typing)} title="Type instead" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 backdrop-blur ${typing ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-white/55'}`}><Keyboard size={16} /></button>
          )}
          {!typing && <div className="flex-1" />}
        </div>
      </div>
    </div>
  )
}
