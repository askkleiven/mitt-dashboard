import { motion } from 'framer-motion'
import { Cloud, CloudOff, Code2, ExternalLink, File, FileArchive, FileAudio, FileImage, FileSpreadsheet, FileText, FileVideo, Folder, FolderOpen, HardDrive, Presentation, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { CardTitle, DemoTag, Glass } from '../components/Glass'
import { useOneDrive, type ODFile, type ODKind } from '../lib/onedrive'
import { ago, compact } from '../lib/format'
import type { Page } from '../components/Sidebar'

const KIND: Record<ODKind, { label: string; icon: (s: number) => ReactNode; color: string }> = {
  doc: { label: 'Documents', icon: (s) => <FileText size={s} />, color: '#60a5fa' },
  pdf: { label: 'PDF', icon: (s) => <FileText size={s} />, color: '#f87171' },
  sheet: { label: 'Sheets', icon: (s) => <FileSpreadsheet size={s} />, color: '#34d399' },
  slides: { label: 'Slides', icon: (s) => <Presentation size={s} />, color: '#fb923c' },
  image: { label: 'Images', icon: (s) => <FileImage size={s} />, color: '#f472b6' },
  video: { label: 'Video', icon: (s) => <FileVideo size={s} />, color: '#a78bfa' },
  audio: { label: 'Audio', icon: (s) => <FileAudio size={s} />, color: '#fbbf24' },
  code: { label: 'Code', icon: (s) => <Code2 size={s} />, color: '#22d3ee' },
  archive: { label: 'Archives', icon: (s) => <FileArchive size={s} />, color: '#94a3b8' },
  other: { label: 'Other', icon: (s) => <File size={s} />, color: '#cbd5e1' },
}

export function bytes(n: number) {
  if (n < 1024) return `${n} B`
  const u = ['KB', 'MB', 'GB', 'TB']; let i = -1
  do { n /= 1024; i++ } while (n >= 1024 && i < u.length - 1)
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`
}

function FileIcon({ k, size = 38 }: { k: ODKind; size?: number }) {
  const c = KIND[k] ?? KIND.other
  return <span className="grid shrink-0 place-items-center rounded-xl ring-1 ring-white/10" style={{ width: size, height: size, background: c.color + '22', color: c.color }}>{c.icon(size * 0.45)}</span>
}

function FileRow({ f, i, compactRow }: { f: ODFile; i: number; compactRow?: boolean }) {
  const od = useOneDrive()
  const [err, setErr] = useState('')
  const act = async (reveal: boolean) => { const e = await od.open(f.sti, reveal); setErr(e ?? ''); if (e) setTimeout(() => setErr(''), 4000) }
  return (
    <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }}
      onDoubleClick={() => act(false)}
      className="group flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors hover:bg-white/[0.06]">
      <FileIcon k={f.type} size={compactRow ? 34 : 38} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium">{f.navn}</div>
        <div className="truncate text-[11.5px] text-white/45">{err ? <span className="text-rose-300">{err}</span> : <>{f.mappe === '.' ? f.rot : f.mappe} · {bytes(f.storrelse)}</>}</div>
      </div>
      <span title={f.sky ? 'Only in the cloud (downloads when opened)' : 'Available on this PC'} className={f.sky ? 'text-sky-300/80' : 'text-emerald-300/80'}>{f.sky ? <Cloud size={14} /> : <HardDrive size={14} />}</span>
      <span className="w-16 text-right text-[11.5px] text-white/50">{ago(f.endret)}</span>
      {!compactRow && (
        <span className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button title="Open" onClick={() => act(false)} className="chip grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><ExternalLink size={14} /></button>
          <button title="Show in folder" onClick={() => act(true)} className="chip grid h-8 w-8 place-items-center rounded-full hover:bg-white/15"><FolderOpen size={14} /></button>
        </span>
      )}
    </motion.div>
  )
}

export function OneDriveCard({ go, delay = 0, className = '' }: { go: (p: Page) => void; delay?: number; className?: string }) {
  const od = useOneDrive()
  return (
    <Glass delay={delay} className={`p-5 ${className}`} onClick={() => go('onedrive')} style={{ cursor: 'pointer' }}>
      <CardTitle icon={<Cloud size={15} />} right={<DemoTag show={!od.live} />}>Recent in OneDrive</CardTitle>
      <div className="space-y-0.5">{od.recent.slice(0, 5).map((f, i) => <FileRow key={f.sti + f.navn} f={f} i={i} compactRow />)}</div>
      <div className="mt-3 flex items-center justify-between text-[11.5px] text-white/45">
        <span>{compact(od.count)} files · {bytes(od.size)}</span><span className="text-white/70">Open OneDrive →</span>
      </div>
    </Glass>
  )
}

export function OneDrivePage() {
  const od = useOneDrive()
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<ODKind | 'all'>('all')
  const [spin, setSpin] = useState(false)
  const files = useMemo(() => od.recent.filter((f) => (kind === 'all' || f.type === kind) && (f.navn + ' ' + f.mappe).toLowerCase().includes(q.toLowerCase())), [od.recent, q, kind])
  const types = (Object.entries(od.types) as [ODKind, number][]).sort((a, b) => b[1] - a[1])
  const total = types.reduce((s, [, n]) => s + n, 0) || 1
  return (
    <div className="grid grid-cols-12 gap-5">
      {!od.live && (
        <Glass hover={false} delay={0.02} className="col-span-12 flex items-center gap-3 p-4 text-[13px] text-amber-100/90">
          <CloudOff size={18} className="shrink-0 text-amber-200" />
          {od.backend ? 'No OneDrive folder was found on this PC, so you are seeing example data. Sign in to the OneDrive app in Windows (the cloud icon by the clock) and it will show up here automatically.'
            : 'Start the app with “Start Dashboard.bat” to see your OneDrive files. Showing example data.'}
        </Glass>
      )}
      <Glass hover={false} accent delay={0.05} className="col-span-12 p-6 xl:col-span-4">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-white/20"><Cloud size={22} /></span>
          <div className="min-w-0">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-white/70">OneDrive</div>
            <div className="truncate text-[13px] text-white/85">{od.roots.map((r) => r.navn).join(' · ')}</div>
          </div>
          <motion.button whileTap={{ scale: 0.9 }} title="Scan again" onClick={async () => { setSpin(true); await od.refresh(); setTimeout(() => setSpin(false), 600) }} className="ml-auto grid h-9 w-9 place-items-center rounded-full bg-white/15 hover:bg-white/25">
            <motion.span animate={spin ? { rotate: 360 } : {}} transition={spin ? { repeat: Infinity, duration: 0.8, ease: 'linear' } : {}}><RefreshCw size={15} /></motion.span>
          </motion.button>
        </div>
        <div className="mt-6 flex items-end gap-6">
          <div><div className="num text-[40px] font-semibold leading-none">{compact(od.count)}{od.truncated ? '+' : ''}</div><div className="mt-1 text-[12px] text-white/70">files</div></div>
          <div><div className="num text-[28px] font-semibold leading-none">{bytes(od.size)}</div><div className="mt-1 text-[12px] text-white/70">total size</div></div>
        </div>
        <div className="mt-6 flex h-2.5 overflow-hidden rounded-full bg-white/15">
          {types.map(([k, n]) => <div key={k} title={`${KIND[k]?.label}: ${n}`} style={{ width: `${(n / total) * 100}%`, background: KIND[k]?.color }} />)}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[12px]">
          {types.slice(0, 8).map(([k, n]) => (
            <div key={k} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: KIND[k]?.color }} /><span className="text-white/80">{KIND[k]?.label}</span><span className="ml-auto text-white/60">{n}</span></div>
          ))}
        </div>
        <div className="mt-5 flex items-center gap-2 text-[12px] text-white/75"><Cloud size={13} />{od.cloudOnly} only in the cloud · <HardDrive size={13} />{od.count - od.cloudOnly} on this PC</div>
      </Glass>

      <Glass hover={false} delay={0.1} className="col-span-12 p-5 xl:col-span-8">
        <CardTitle icon={<FileText size={15} />} right={<DemoTag show={!od.live} />}>Recently changed</CardTitle>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="chip flex flex-1 items-center gap-2 rounded-2xl px-3 py-2 text-white/50">
            <Search size={14} /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter recent files…" className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-white/40" />
          </div>
          {(['all', 'doc', 'pdf', 'sheet', 'slides', 'image', 'video'] as const).map((k) => (
            <button key={k} onClick={() => setKind(k)} className={`rounded-full px-3 py-1.5 text-[12px] font-medium ${kind === k ? 'bg-white text-zinc-900' : 'chip text-white/70 hover:text-white'}`}>{k === 'all' ? 'All' : KIND[k].label}</button>
          ))}
        </div>
        <div className="scroll-area max-h-[520px] space-y-0.5 overflow-y-auto pr-1">
          {files.length ? files.map((f, i) => <FileRow key={f.sti + f.navn} f={f} i={Math.min(i, 15)} />) : <div className="py-10 text-center text-[13px] text-white/45">No files match.</div>}
        </div>
        <p className="mt-3 text-[11px] text-white/40">Double-click a file to open it. The dashboard only reads file names and dates; it never changes, uploads or deletes anything.</p>
      </Glass>

      <Glass hover={false} delay={0.15} className="col-span-12 p-5">
        <CardTitle icon={<Folder size={15} />}>Folders</CardTitle>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {od.folders.slice(0, 18).map((f, i) => (
            <motion.button key={f.sti + f.navn} whileHover={{ y: -3 }} whileTap={{ scale: 0.97 }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 * i }}
              onClick={() => od.open(f.sti)} className="chip flex items-center gap-3 rounded-2xl p-3 text-left hover:bg-white/10">
              <Folder size={20} className="shrink-0 text-sky-300" />
              <div className="min-w-0"><div className="truncate text-[13px] font-medium">{f.navn}</div><div className="text-[11px] text-white/45">{ago(f.endret)}</div></div>
            </motion.button>
          ))}
        </div>
      </Glass>
    </div>
  )
}
