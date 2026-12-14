import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownToLine, CheckCircle2, Loader2, RefreshCw, Sparkles, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useDash } from '../lib/data'
import { CardTitle, Glass } from './Glass'

type Phase = { kind: 'idle' } | { kind: 'working'; text: string } | { kind: 'error'; text: string } | { kind: 'manual' }

/** Shared install logic: asks the backend to install, then waits until the new version answers and reloads. */
function useInstaller() {
  const d = useDash()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  async function waitForNewVersion(from: number) {
    setPhase({ kind: 'working', text: 'Restarting…' })
    const t0 = Date.now()
    while (Date.now() - t0 < 90_000) {
      await new Promise((r) => setTimeout(r, 1500))
      try {
        const r = await fetch('/api/state', { cache: 'no-store' })
        const j = await r.json()
        if ((j?.oppdatering?.versjon ?? 0) !== from) { location.reload(); return }
      } catch { /* server is restarting */ }
    }
    setPhase({ kind: 'manual' })
  }
  async function run(req: () => Promise<Response>, label: string) {
    const from = d.update.version
    setPhase({ kind: 'working', text: label })
    try {
      const r = await req()
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Update failed')
      if (j.omstart) await waitForNewVersion(from)
      else setPhase({ kind: 'manual' })
    } catch (e) { setPhase({ kind: 'error', text: (e as Error).message }) }
  }
  return {
    phase, setPhase,
    installLatest: () => run(() => fetch('/api/update/install', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), 'Downloading update…'),
    installFile: (f: File) => run(() => fetch('/api/update/upload', { method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: f }), 'Installing update…'),
  }
}

function Overlay({ phase, onClose }: { phase: Phase; onClose: () => void }) {
  return (
    <AnimatePresence>
      {phase.kind !== 'idle' && phase.kind !== 'error' && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-black/50 backdrop-blur-sm">
          <motion.div initial={{ scale: 0.95, y: 10 }} animate={{ scale: 1, y: 0 }} className="glass glass-strong w-[380px] !bg-[#120f18]/95 p-7 text-center">
            {phase.kind === 'working' ? (
              <>
                <Loader2 size={34} className="mx-auto animate-spin text-rose-300" />
                <div className="mt-4 text-[16px] font-semibold">{phase.text}</div>
                <p className="mt-1.5 text-[12.5px] text-white/55">Your settings and keys are kept. This takes a few seconds.</p>
              </>
            ) : (
              <>
                <CheckCircle2 size={34} className="mx-auto text-emerald-300" />
                <div className="mt-4 text-[16px] font-semibold">Update installed</div>
                <p className="mt-1.5 text-[12.5px] text-white/55">Close the black window and start “Start Dashboard.bat” again to finish.</p>
                <button onClick={onClose} className="mt-5 rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-zinc-900">OK</button>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Small pill in the top bar when a new version is out. */
export function UpdatePill() {
  const d = useDash(), ins = useInstaller()
  if (!d.update.available) return null
  return (
    <>
      <motion.button initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.95 }} onClick={ins.installLatest}
        title={ins.phase.kind === 'error' ? ins.phase.text : d.update.notes || undefined}
        className="inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-4 py-2 text-[13px] font-semibold text-emerald-200 hover:bg-emerald-400/25">
        <Sparkles size={15} />{ins.phase.kind === 'error' ? 'Update failed – retry' : `Update to v${d.update.latest}`}
      </motion.button>
      <Overlay phase={ins.phase} onClose={() => ins.setPhase({ kind: 'idle' })} />
    </>
  )
}

/** Settings card: version, check now, install, install from file. */
export function UpdateCard() {
  const d = useDash(), u = d.update, ins = useInstaller()
  const [checking, setChecking] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { if (ins.phase.kind === 'error') setMsg(ins.phase.text) }, [ins.phase])
  return (
    <Glass hover={false} delay={0.18} className="p-6">
      <CardTitle icon={<ArrowDownToLine size={15} />} right={<span className="num text-[12px] text-white/45">Version {u.version || '?'}</span>}>Updates</CardTitle>
      {!d.google.backend ? <p className="text-[12.5px] text-white/55">Start the app with “Start Dashboard.bat” to update it.</p> : (
        <>
          <div className="chip flex items-center gap-3 rounded-2xl p-3.5 text-[12.5px]">
            {u.available ? <span className="text-emerald-300">New version v{u.latest} is ready</span>
              : u.error ? <span className="text-white/60">{u.error}</span>
              : u.latest ? <span className="text-white/70">✓ You have the newest version</span>
              : <span className="text-white/60">Not checked yet</span>}
            <button disabled={checking} onClick={async () => { setChecking(true); setMsg(''); try { await fetch('/api/update?force=1'); await d.actions.refresh() } finally { setChecking(false) } }}
              className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-white/60 hover:text-white disabled:opacity-50"><RefreshCw size={13} className={checking ? 'animate-spin' : ''} />Check</button>
          </div>
          {u.available && (
            <>
              {u.notes && <div className="scroll-area mt-3 max-h-28 overflow-y-auto whitespace-pre-line rounded-2xl bg-white/[0.04] p-3 text-[12px] leading-relaxed text-white/65">{u.notes}</div>}
              <button onClick={ins.installLatest} className="mt-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 px-5 py-2.5 text-[13px] font-semibold text-zinc-950"><Sparkles size={15} />Install and restart</button>
            </>
          )}
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-[12px] text-white/50 hover:text-white/80">
            <Upload size={13} />Install from a downloaded update file (.zip)
            <input type="file" accept=".zip" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) ins.installFile(f); e.target.value = '' }} />
          </label>
          {msg && <p className="mt-2 text-[12px] text-rose-300">{msg}</p>}
          <p className="mt-3 text-[11.5px] leading-relaxed text-white/45">The app checks for new versions automatically. Updating keeps your settings, calendar and keys (they live in your user folder, not in the app folder).</p>
        </>
      )}
      <Overlay phase={ins.phase} onClose={() => ins.setPhase({ kind: 'idle' })} />
    </Glass>
  )
}
