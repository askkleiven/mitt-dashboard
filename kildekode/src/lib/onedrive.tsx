import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type ODKind = 'doc' | 'pdf' | 'sheet' | 'slides' | 'image' | 'video' | 'audio' | 'code' | 'archive' | 'other'
export type ODFile = { navn: string; sti: string; mappe: string; rot: string; storrelse: number; endret: number; type: ODKind; sky: boolean; festet: boolean }
export type ODFolder = { navn: string; sti: string; rot: string; endret: number }
export type OneDrive = {
  live: boolean; backend: boolean; found: boolean; loading: boolean; fetched: number
  roots: { sti: string; navn: string; type: string }[]
  recent: ODFile[]; folders: ODFolder[]; count: number; size: number; types: Partial<Record<ODKind, number>>; cloudOnly: number; truncated: boolean
  refresh: () => Promise<void>; open: (path: string, reveal?: boolean) => Promise<string | null>
}

const now = Date.now() / 1000
const H = 3600
const DEMO_FILES: ODFile[] = [
  ['Quiz script – Space round.docx', 'Bet You Can\'t/Scripts', 'doc', 0.4 * H, 48_200],
  ['Thumbnail ideas.pptx', 'Bet You Can\'t/Design', 'slides', 2.1 * H, 3_400_000],
  ['Kanal-budsjett 2027.xlsx', 'Økonomi', 'sheet', 5 * H, 61_000],
  ['Norsk – novelle innlevering.docx', 'Skole/Norsk', 'doc', 22 * H, 120_000],
  ['Matte kap 4 oppgaver.pdf', 'Skole/Matte', 'pdf', 26 * H, 2_100_000],
  ['IMG_2041.jpg', 'Bilder/Kamerabilder', 'image', 30 * H, 3_800_000],
  ['Short #12 final.mp4', 'Bet You Can\'t/Export', 'video', 49 * H, 84_000_000],
  ['Intro jingle.mp3', 'Bet You Can\'t/Lyd', 'audio', 72 * H, 1_900_000],
  ['quizmaker-backup.zip', 'Backup', 'archive', 120 * H, 280_000_000],
].map(([navn, mappe, type, ago, size], i) => ({ navn: navn as string, sti: '', mappe: mappe as string, rot: 'OneDrive', storrelse: size as number, endret: now - (ago as number), type: type as ODKind, sky: i % 3 === 2, festet: false }))
const DEMO: Omit<OneDrive, 'refresh' | 'open' | 'backend' | 'loading'> = {
  live: false, found: false, fetched: now, roots: [{ sti: '', navn: 'OneDrive', type: 'OneDrive' }],
  recent: DEMO_FILES,
  folders: ['Bet You Can\'t', 'Skole', 'Bilder', 'Dokumenter', 'Økonomi', 'Backup'].map((n, i) => ({ navn: n, sti: '', rot: 'OneDrive', endret: now - i * 9 * H })),
  count: 1284, size: 14.2e9, types: { doc: 212, pdf: 96, sheet: 41, slides: 23, image: 702, video: 88, audio: 34, code: 12, archive: 9, other: 67 }, cloudOnly: 311, truncated: false,
}

const Ctx = createContext<OneDrive | null>(null)

export function OneDriveProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState({ ...DEMO, backend: true, loading: true })
  const load = useCallback(async (force = false) => {
    try {
      const r = await fetch('/api/onedrive' + (force ? '?refresh=1' : ''))
      if (!r.ok) throw new Error()
      const j = await r.json()
      if (!j.rotter?.length) { setSt({ ...DEMO, backend: true, loading: false }); return }
      setSt({ live: true, backend: true, found: true, loading: false, fetched: j.hentet, roots: j.rotter, recent: j.nyeste, folders: j.mapper, count: j.antall, size: j.storrelse, types: j.typer, cloudOnly: j.bareSky, truncated: j.avkortet })
    } catch { setSt({ ...DEMO, backend: false, loading: false }) }
  }, [])
  useEffect(() => { load(); const t = setInterval(() => load(), 60_000); return () => clearInterval(t) }, [load])
  const open = useCallback(async (path: string, reveal = false) => {
    if (!path) return 'This is example data.'
    try {
      const r = await fetch('/api/onedrive/open', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path, reveal }) })
      const j = await r.json().catch(() => ({}))
      return r.ok ? null : (j.error || 'Could not open the file.')
    } catch { return 'Lost connection to the app.' }
  }, [])
  return <Ctx.Provider value={{ ...st, refresh: () => load(true), open }}>{children}</Ctx.Provider>
}
export function useOneDrive() {
  const v = useContext(Ctx)
  if (!v) throw new Error('OneDriveProvider missing')
  return v
}

export function oneDriveSnapshot(od: OneDrive) {
  if (!od.live) return ''
  const age = (t: number) => { const h = (Date.now() / 1000 - t) / 3600; return h < 1 ? 'under 1 hour ago' : h < 48 ? `${Math.round(h)} hours ago` : `${Math.round(h / 24)} days ago` }
  return '\n## OneDrive (local synced folder, file names only)\n' + `${od.count} files. Recently changed:\n` +
    od.recent.slice(0, 15).map((f) => `- ${f.navn} (folder: ${f.mappe === '.' ? f.rot : f.mappe}, changed ${age(f.endret)})`).join('\n')
}
