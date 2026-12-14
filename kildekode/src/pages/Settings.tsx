import { motion } from 'framer-motion'
import { Check, KeyRound, LogIn, LogOut, Mic, Palette, User, Users } from 'lucide-react'
import { pickVoice, setVoicePref, speechText, useVoicePrefs, useVoices, VOICE_LANGS, SpeechRec, type VoiceLang } from '../lib/voice'
import { useEffect, useState } from 'react'
import { useDash } from '../lib/data'
import { BLURS, TINTS, useTheme, type BlurLevel, type Tint } from '../lib/theme'
import { CardTitle, Glass } from '../components/Glass'
import { JarvisOrb } from '../components/Orb'
import { UpdateCard } from '../components/Update'
import { WEB } from '../lib/env'

const SWATCH: Record<Tint, string> = {
  neutral: 'from-zinc-200 to-zinc-500', blue: 'from-sky-300 to-blue-600', purple: 'from-violet-300 to-purple-600',
  emerald: 'from-emerald-300 to-teal-600', rose: 'from-rose-300 to-rose-600',
}

export function Settings() {
  const t = useTheme(), d = useDash()
  const [msg, setMsg] = useState('')
  const g = d.google
  return (
    <div className="grid grid-cols-12 gap-5">
      <div className="col-span-12 space-y-5 xl:col-span-6">
      <Glass hover={false} delay={0.05} className="p-6">
        <CardTitle icon={<Palette size={15} />}>Appearance</CardTitle>
        <div className="text-[12px] font-semibold uppercase tracking-wider text-white/45">Glass tint</div>
        <div className="mt-3 grid grid-cols-5 gap-3">
          {(Object.keys(TINTS) as Tint[]).map((k) => (
            <motion.button key={k} whileHover={{ y: -3 }} whileTap={{ scale: 0.96 }} onClick={() => t.setTint(k)}
              className={`chip relative rounded-2xl p-3 text-left ${t.tint === k ? 'ring-2 ring-white/60' : ''}`}>
              <div className={`h-12 rounded-xl bg-gradient-to-br ${SWATCH[k]} opacity-80`} />
              <div className="mt-2 text-[12.5px] font-semibold">{TINTS[k].label}</div>
              {t.tint === k && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full bg-white text-black"><Check size={12} /></span>}
            </motion.button>
          ))}
        </div>
        <div className="mt-7 text-[12px] font-semibold uppercase tracking-wider text-white/45">Glass smoothness (blur)</div>
        <div className="chip relative mt-3 grid grid-cols-3 rounded-2xl p-1">
          {(Object.keys(BLURS) as BlurLevel[]).map((k) => (
            <button key={k} onClick={() => t.setBlur(k)} className="relative rounded-xl py-2.5 text-[13px] font-semibold">
              {t.blur === k && <motion.span layoutId="blur-pill" className="absolute inset-0 rounded-xl bg-white/15 ring-1 ring-white/20" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative">{BLURS[k].label} <span className="text-white/40">· {BLURS[k].px}px</span></span>
            </button>
          ))}
        </div>
      </Glass>
        <Glass hover={false} delay={0.08} className="p-6">
          <CardTitle icon={<User size={15} />}>You</CardTitle>
          <label className="text-[12px] text-white/50">Name in the greeting</label>
          <input className="field mt-1.5" value={t.name} onChange={(e) => t.setName(e.target.value.slice(0, 40))} placeholder="Your name" />
        </Glass>
        <VoiceSettings />
        {!WEB && <UpdateCard />}
      </div>

      <div className="col-span-12 space-y-5 xl:col-span-6">
        <ClaudeSettings />
        <Glass hover={false} delay={0.15} className="p-6">
          <CardTitle icon={<KeyRound size={15} />}>Google (YouTube, Gmail, Calendar)</CardTitle>
          {WEB ? <WebGoogle /> : !g.backend ? <p className="text-[12.5px] text-white/55">Start the app with “Start Dashboard.bat” to connect Google.</p> : (
            <>
              <div className="chip rounded-2xl p-3.5 text-[12.5px]">
                {!g.client ? 'No key file yet. Choose the client_secret_….json file from Google Cloud (Desktop app).'
                  : g.login.status === 'venter' ? <span className="text-amber-100">Waiting for Google… Finish the login in the browser tab that opened.</span>
                  : !g.loggedIn ? 'Key file ready. Press “Log in with Google”.'
                  : <>
                      {g.account && <div className="mb-1.5 text-white/80">Logged in as <span className="font-semibold text-white">{g.account}</span></div>}
                      <div className="flex flex-wrap gap-3">{(['youtube', 'gmail', 'calendar'] as const).map((k) => <span key={k} className={g.access[k] ? 'text-emerald-300' : 'text-rose-300'}>{g.access[k] ? '✓' : '✕'} {k === 'youtube' ? 'YouTube' : k === 'gmail' ? 'Gmail' : 'Calendar'}</span>)}</div>
                    </>}
              </div>
              {g.login.status === 'venter' && g.login.url && (
                <p className="mt-2 text-[12px] text-white/60">Don’t see it? <a href={g.login.url} target="_blank" rel="noreferrer" className="font-semibold text-rose-300 underline">Open the Google login page</a> — it may be hidden behind this window.</p>
              )}
              {(g.login.status === 'feil' || g.login.status === 'mangler') && g.login.message && <p className="mt-2 text-[12px] text-rose-300">{g.login.message}</p>}
              {!g.client && (
                <input type="file" accept=".json" className="mt-3 block w-full text-[12px] text-white/60 file:mr-3 file:rounded-full file:border-0 file:bg-white/15 file:px-4 file:py-2 file:text-white"
                  onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await d.actions.uploadClient(await f.text()); setMsg('Key file saved ✓') } catch (x) { setMsg(String((x as Error).message)) } }} />
              )}
              <div className="mt-4 flex flex-wrap gap-2.5">
                {g.client && !g.loggedIn && <button onClick={async () => { setMsg(''); try { await d.actions.login() } catch (x) { setMsg((x as Error).message) } }} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-400 to-rose-600 px-4 py-2 text-[13px] font-semibold"><LogIn size={15} />{g.login.status === 'venter' ? 'Start login again' : 'Log in with Google'}</button>}
                {g.loggedIn && <button onClick={async () => { setMsg(''); try { await d.actions.login() } catch (x) { setMsg((x as Error).message) } }} className="chip inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold hover:bg-white/15"><LogIn size={15} />Log in again</button>}
                {g.loggedIn && <button onClick={async () => { setMsg(''); await d.actions.logout(); try { await d.actions.login() } catch (x) { setMsg((x as Error).message) } }} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-400 to-rose-600 px-4 py-2 text-[13px] font-semibold"><Users size={15} />Switch account</button>}
                {g.loggedIn && <button onClick={() => { setMsg(''); d.actions.logout() }} className="chip inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold hover:bg-white/15"><LogOut size={15} />Disconnect</button>}
              </div>
              {msg && <p className="mt-3 text-[12px] text-amber-100/90">{msg}</p>}
              <p className="mt-4 text-[11.5px] leading-relaxed text-white/45">Read-only access: the app cannot send email, change your calendar or upload videos. You never type a password here — login happens at Google. In test mode Google asks you to log in again every 7 days. Data is stored only on this PC{g.dataDir ? `: ${g.dataDir}` : ''}.</p>
            </>
          )}
        </Glass>
      </div>
    </div>
  )
}

function KeyForm({ placeholder, onSave, okText }: { placeholder: string; onSave: (k: string) => Promise<void>; okText: string }) {
  const [key, setKey] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <form className="flex gap-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true); setMsg(null)
        try { await onSave(key.trim()); setKey(''); setMsg({ ok: true, text: okText }) } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } finally { setBusy(false) }
      }}>
        <input type="password" autoComplete="off" spellCheck={false} className="field" placeholder={placeholder} value={key} onChange={(e) => setKey(e.target.value)} />
        <button disabled={busy || !key.trim()} className="shrink-0 rounded-full bg-gradient-to-r from-violet-400 to-rose-500 px-5 text-[13px] font-semibold disabled:opacity-50">{busy ? 'Checking…' : 'Save'}</button>
      </form>
      {msg && <p className={`mt-2 text-[12px] ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
    </>
  )
}

function SavedKey({ masked, onRemove }: { masked: string; onRemove: () => void }) {
  return (
    <div className="chip flex items-center gap-3 rounded-2xl p-3.5 text-[12.5px]">
      <span className="text-emerald-300">✓ Key saved</span><span className="num text-white/45">{masked}</span>
      <button onClick={onRemove} className="ml-auto text-[12px] text-white/50 hover:text-rose-300">Remove</button>
    </div>
  )
}

const BRAINS: { id: 'auto' | 'gemini' | 'claude'; label: string; sub: string }[] = [
  { id: 'auto', label: 'Auto', sub: 'Claude if it has a key, else Gemini' },
  { id: 'gemini', label: 'Gemini', sub: 'Google' },
  { id: 'claude', label: 'Claude', sub: 'Anthropic' },
]

function ClaudeSettings() {
  const d = useDash(), c = d.claude
  if (!d.google.backend) return (
    <Glass hover={false} delay={0.12} className="p-6">
      <CardTitle icon={<JarvisOrb size={22} />}>JARVIS</CardTitle>
      <p className="text-[12.5px] text-white/55">Start the app with “Start Dashboard.bat” to set up JARVIS.</p>
    </Glass>
  )
  return (
    <>
      <Glass hover={false} delay={0.12} className="p-6">
        <CardTitle icon={<JarvisOrb size={22} />} right={<span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${c.ready ? 'bg-emerald-400/10 text-emerald-300 ring-emerald-300/20' : 'bg-amber-300/10 text-amber-200 ring-amber-200/20'}`}>{c.ready ? `Using ${c.activeModel}` : 'Needs a key'}</span>}>JARVIS</CardTitle>
        {!WEB && <><div className="text-[12px] text-white/50">Brain</div>
        <div className="chip relative mt-1.5 grid grid-cols-3 rounded-2xl p-1">
          {BRAINS.map((b) => (
            <button key={b.id} onClick={() => d.actions.setBrain(b.id)} className="relative rounded-xl px-2 py-2 text-center">
              {c.brain === b.id && <motion.span layoutId="brain-pill" className="absolute inset-0 rounded-xl bg-white/15 ring-1 ring-white/20" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
              <span className="relative block text-[13px] font-semibold">{b.label}</span>
              <span className="relative block text-[10.5px] text-white/45">{b.sub}</span>
            </button>
          ))}
        </div></>}
        {WEB && <p className="text-[12.5px] leading-relaxed text-white/55">On the phone {c.name || 'JARVIS'} thinks with Google Gemini, straight from this phone. Paste your Gemini key below.</p>}
        <PersonaEditor />
      </Glass>

      <Glass hover={false} delay={0.14} className="p-6">
        <CardTitle icon={<span className="text-[15px] font-bold text-sky-300">G</span>} right={c.active === 'gemini' ? <span className="text-[11px] text-white/45">active</span> : undefined}>Gemini (Google)</CardTitle>
        {c.gemini.hasKey ? <SavedKey masked={c.gemini.masked} onRemove={() => d.actions.forgetGeminiKey()} />
          : <KeyForm placeholder="Paste your Gemini key (AIza… or AQ.…)" okText="Key saved and verified ✓" onSave={d.actions.saveGeminiKey} />}
        {c.gemini.hasKey && <GeminiTest />}
        {c.gemini.hasKey && c.gemini.models.length > 0 && (
          <>
            <label className="mt-4 block text-[12px] text-white/50">Model</label>
            <select className="field mt-1.5" value={c.gemini.model} onChange={(e) => d.actions.setGeminiModel(e.target.value)}>
              {c.gemini.models.map((m) => <option key={m.id} value={m.id} className="bg-zinc-900">{m.name}</option>)}
            </select>
          </>
        )}
        <p className="mt-3 text-[11.5px] leading-relaxed text-white/45">Get a key at aistudio.google.com/apikey{WEB ? '' : ' (see “GUIDE - koble til Gemini.txt”)'}. Google requires you to be 18+. In Norway/EU Google’s terms allow only the paid tier, which costs very little for a dashboard like this. {WEB ? 'The key is stored only on this phone, and is sent only to Google.' : 'The key is stored only on this PC.'}</p>
      </Glass>

      {!WEB && <Glass hover={false} delay={0.16} className="p-6">
        <CardTitle icon={<span className="text-[15px] font-bold text-orange-300">C</span>} right={c.active === 'claude' ? <span className="text-[11px] text-white/45">active</span> : undefined}>Claude (Anthropic)</CardTitle>
        {c.importError ? <p className="text-[12.5px] text-rose-200">The Claude library is missing in the app folder. Unzip the whole zip file again. ({c.importError})</p> : (
          <>
            {c.hasKey ? <SavedKey masked={c.masked} onRemove={() => d.actions.forgetClaudeKey()} />
              : <KeyForm placeholder="sk-ant-…" okText="Key saved and verified ✓" onSave={d.actions.saveClaudeKey} />}
            <label className="mt-4 block text-[12px] text-white/50">Model</label>
            <select className="field mt-1.5" value={c.model} onChange={(e) => d.actions.setClaudeModel(e.target.value)}>
              {c.models.map((m) => <option key={m.id} value={m.id} className="bg-zinc-900">{m.name}{m.id === 'claude-opus-5-5' ? ' (smartest)' : m.id === 'claude-haiku-5-5' ? ' (cheapest, fastest)' : ''}</option>)}
            </select>
            <p className="mt-3 text-[11.5px] leading-relaxed text-white/45">Get a key at console.anthropic.com → API Keys (18+, paid per use, separate from a Claude.ai subscription). The key is stored only on this PC.</p>
          </>
        )}
      </Glass>}
    </>
  )
}

function PersonaEditor() {
  const d = useDash(), c = d.claude
  const [text, setText] = useState(c.persona)
  const [name, setName] = useState(c.name)
  const [saved, setSaved] = useState(false)
  useEffect(() => { setText(c.persona); setName(c.name) }, [c.persona, c.name])
  const dirty = text.trim() !== c.persona.trim() || name.trim() !== c.name
  return (
    <div className="mt-5">
      <div className="flex items-end gap-3">
        <div className="w-40">
          <label className="block text-[12px] text-white/50">Assistant name</label>
          <input className="field mt-1.5" value={name} maxLength={30} onChange={(e) => { setName(e.target.value); setSaved(false) }} />
        </div>
        <div className="hidden flex-1 pb-2.5 text-right sm:block text-[11px] text-white/40">{c.defaultPersona ? 'Default personality' : 'Custom personality'}</div>
      </div>
      <label className="mt-3 block text-[12px] text-white/50">Personality / system prompt</label>
      <textarea className="field scroll-area mt-1.5 h-44 resize-y font-mono !text-[11.5px] leading-relaxed" value={text} maxLength={20000}
        onChange={(e) => { setText(e.target.value); setSaved(false) }} />
      <div className="mt-2 flex items-center gap-2">
        <button disabled={!dirty} onClick={async () => { await d.actions.setPersona({ persona: text, name }); setSaved(true) }}
          className="rounded-full bg-gradient-to-r from-violet-400 to-rose-500 px-4 py-1.5 text-[12.5px] font-semibold disabled:opacity-40">{saved && !dirty ? 'Saved ✓' : 'Save'}</button>
        {!c.defaultPersona && <button onClick={() => d.actions.setPersona({ reset: true })} className="chip rounded-full px-4 py-1.5 text-[12.5px] hover:bg-white/15">Reset to default</button>}
        <span className="ml-auto hidden text-[11px] text-white/35 sm:inline">Applies to new messages. Dashboard info is still added automatically.</span>
      </div>
    </div>
  )
}

function VoiceSettings() {
  const p = useVoicePrefs(), voices = useVoices(), d = useDash()
  const base = p.lang.slice(0, 2)
  const list = voices.filter((v) => v.lang.toLowerCase().startsWith(base) || (base === 'nb' && /^(no|nn)/i.test(v.lang)))
  const auto = pickVoice(voices, p.lang, '')
  const test = () => {
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(speechText(p.lang === 'nb-NO' ? `Hei! Jeg er ${d.claude.name || 'JARVIS'}. Trykk på mikrofonen og spør meg om hva som helst.` : `Hello. I am ${d.claude.name || 'JARVIS'}. Press the microphone and ask me anything.`))
    const v = pickVoice(voices, p.lang, p.voice); if (v) { u.voice = v; u.lang = v.lang } else u.lang = p.lang
    u.rate = p.rate; speechSynthesis.speak(u)
  }
  return (
    <Glass hover={false} delay={0.13} className="p-6">
      <CardTitle icon={<Mic size={15} />}>Voice (Ask {d.claude.name || 'JARVIS'})</CardTitle>
      <label className="text-[12px] text-white/50">Language I speak</label>
      <div className="chip relative mt-1.5 grid grid-cols-2 rounded-2xl p-1">
        {VOICE_LANGS.map((l) => (
          <button key={l.id} onClick={() => { setVoicePref('voiceLang', l.id as VoiceLang); setVoicePref('voiceName', '') }} className="relative rounded-xl py-2 text-[13px] font-semibold">
            {p.lang === l.id && <motion.span layoutId="lang-pill" className="absolute inset-0 rounded-xl bg-white/15 ring-1 ring-white/20" />}
            <span className="relative">{l.label}</span>
          </button>
        ))}
      </div>
      <label className="mt-4 block text-[12px] text-white/50">Voice that reads the answers</label>
      <select className="field mt-1.5" value={p.voice} onChange={(e) => setVoicePref('voiceName', e.target.value)}>
        <option value="">Automatic{auto ? ` (${auto.name})` : ''}</option>
        {list.map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
      </select>
      <div className="mt-4 flex items-center gap-3">
        <label className="text-[12px] text-white/50">Speed</label>
        <input type="range" min={0.8} max={1.4} step={0.05} value={p.rate} onChange={(e) => setVoicePref('voiceRate', e.target.value)} className="flex-1 accent-rose-400" />
        <span className="w-10 text-right text-[12px] text-white/60">{p.rate.toFixed(2)}×</span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button onClick={test} className="chip rounded-full px-4 py-2 text-[13px] font-semibold hover:bg-white/15">Test voice</button>
        <label className="ml-auto inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-white/70">
          <input type="checkbox" checked={p.speak} onChange={(e) => setVoicePref('speak', e.target.checked ? '1' : '0')} className="accent-rose-400" />Read answers aloud
        </label>
      </div>
      <p className="mt-4 text-[11.5px] leading-relaxed text-white/45">
        {SpeechRec ? (WEB ? 'Press the round button, speak, and he answers out loud. The first time, allow the microphone. Speech recognition is done online by Apple/Google; nothing is saved by the dashboard.' : 'Press the round button at the bottom right (or Ctrl+J), speak, and he answers out loud. The first time, allow the microphone. Speech recognition in Edge/Chrome is done by Microsoft/Google online; nothing is saved by the dashboard.') : 'This browser can\u2019t recognise speech, so you type the question instead.'}
        {!list.length && voices.length > 0 && p.lang === 'nb-NO' && ' No Norwegian voice is installed, so answers are read with a default voice. Edge has “Microsoft Pernille/Finn Online” built in.'}
      </p>
    </Glass>
  )
}

function GeminiTest() {
  const [res, setRes] = useState<{ ok: boolean; melding: string } | null>(null)
  const [busy, setBusy] = useState(false)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button disabled={busy} onClick={async () => { setBusy(true); setRes(null); try { const r = await fetch('/api/gemini/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); setRes(await r.json()) } catch { setRes({ ok: false, melding: 'Mistet kontakten med appen.' }) } finally { setBusy(false) } }}
        className="chip rounded-full px-4 py-2 text-[12.5px] font-semibold hover:bg-white/15 disabled:opacity-50">{busy ? 'Testing…' : 'Test connection'}</button>
      {res && <span className={`text-[12px] ${res.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{res.melding}</span>}
    </div>
  )
}

function WebGoogle() {
  const d = useDash(), g = d.google
  const [cid, setCid] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return (
    <>
      <div className="chip rounded-2xl p-3.5 text-[12.5px]">
        {!g.client ? 'Optional. Paste the Client ID of a “Web application” OAuth client from Google Cloud to see your real YouTube, Gmail and Calendar here.'
          : !g.loggedIn ? 'Client ID saved. Press “Log in with Google”.'
          : <div className="flex flex-wrap gap-3">{(['youtube', 'gmail', 'calendar'] as const).map((k) => <span key={k} className={g.access[k] ? 'text-emerald-300' : 'text-rose-300'}>{g.access[k] ? '✓' : '✕'} {k === 'youtube' ? 'YouTube' : k === 'gmail' ? 'Gmail' : 'Calendar'}</span>)}</div>}
      </div>
      {!g.client && (
        <form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); setMsg(null); try { await d.actions.uploadClient(cid.trim()); setCid(''); setMsg({ ok: true, text: 'Client ID saved ✓' }) } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } }}>
          <input className="field" spellCheck={false} autoComplete="off" placeholder="…apps.googleusercontent.com" value={cid} onChange={(e) => setCid(e.target.value)} />
          <button disabled={!cid.trim()} className="shrink-0 rounded-full bg-gradient-to-r from-violet-400 to-rose-500 px-5 text-[13px] font-semibold disabled:opacity-50">Save</button>
        </form>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5">
        {g.client && <button onClick={async () => { setMsg(null); try { await d.actions.login(); setMsg({ ok: true, text: 'Connected ✓ Data arrives in a few seconds.' }) } catch (x) { setMsg({ ok: false, text: (x as Error).message }) } }} className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-400 to-rose-600 px-4 py-2 text-[13px] font-semibold"><LogIn size={15} />{g.loggedIn ? 'Log in again' : 'Log in with Google'}</button>}
        {g.loggedIn && <button onClick={() => d.actions.logout()} className="chip inline-flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-semibold hover:bg-white/15"><LogOut size={15} />Log out</button>}
        {g.client && !g.loggedIn && <button onClick={async () => { localStorage.removeItem('gdw.clientId'); await d.actions.refresh() }} className="chip rounded-full px-4 py-2 text-[13px] hover:bg-white/15">Change Client ID</button>}
      </div>
      {msg && <p className={`mt-3 text-[12px] ${msg.ok ? 'text-emerald-300' : 'text-rose-300'}`}>{msg.text}</p>}
      <p className="mt-4 text-[11.5px] leading-relaxed text-white/45">Read-only access. You never type a password in this app — login happens at Google. Google lets the phone stay signed in for about an hour at a time, then you press “Log in again”. Everything is stored only on this phone.</p>
    </>
  )
}
