import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { CalEvent } from '../lib/data'
import { isoDay } from '../lib/format'

const WD = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

export function MonthGrid({ events, selected, onSelect, big = false }: { events: CalEvent[]; selected: string; onSelect: (d: string) => void; big?: boolean }) {
  const [view, setView] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1) })
  const today = isoDay(new Date())
  const byDay = useMemo(() => { const m: Record<string, CalEvent[]> = {}; events.forEach((e) => (m[e.day] ||= []).push(e)); return m }, [events])
  const start = new Date(view); start.setDate(1 - ((view.getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d })
  const shift = (n: number) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1))
  const key = view.toISOString().slice(0, 7)
  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <div className={`${big ? 'text-xl' : 'text-[14px]'} font-semibold tracking-tight`}>{view.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</div>
        <div className="ml-auto flex gap-1">
          <button onClick={() => shift(-1)} className="chip grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"><ChevronLeft size={15} /></button>
          <button onClick={() => { const n = new Date(); setView(new Date(n.getFullYear(), n.getMonth(), 1)); onSelect(today) }} className="chip rounded-full px-2.5 text-[11px] hover:bg-white/15">Today</button>
          <button onClick={() => shift(1)} className="chip grid h-7 w-7 place-items-center rounded-full hover:bg-white/15"><ChevronRight size={15} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[10.5px] font-semibold uppercase tracking-wider text-white/40">{WD.map((d, i) => <div key={i} className="pb-1">{d}</div>)}</div>
      <AnimatePresence mode="wait">
        <motion.div key={key} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.25 }} className="grid grid-cols-7 gap-1">
          {cells.map((d) => {
            const k = isoDay(d), ev = byDay[k] || [], out = d.getMonth() !== view.getMonth(), isToday = k === today, sel = k === selected
            return (
              <button key={k} onClick={() => onSelect(k)}
                className={`relative rounded-xl text-left transition ${big ? 'min-h-[96px] p-2' : 'grid h-9 place-items-center'} ${out ? 'opacity-35' : ''}
                  ${isToday ? 'bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-[0_8px_24px_-6px_rgba(244,63,94,.7)]' : sel ? 'bg-white/15 ring-1 ring-white/25' : 'hover:bg-white/[0.07]'} ${big && !isToday ? 'bg-white/[0.03]' : ''}`}>
                <span className={`${big ? 'text-[13px]' : 'text-[12.5px]'} font-semibold`}>{d.getDate()}</span>
                {!big && ev.length > 0 && <span className={`absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${isToday ? 'bg-white' : 'bg-rose-400'}`} />}
                {big && ev.slice(0, 3).map((e) => (
                  <div key={e.id} className={`mt-1 truncate rounded-md px-1.5 py-0.5 text-[10.5px] ${e.source === 'google' ? 'bg-sky-400/20 text-sky-100' : isToday ? 'bg-white/25' : 'bg-rose-400/20 text-rose-100'}`}>{e.time && <b className="mr-1">{e.time}</b>}{e.title}</div>
                ))}
                {big && ev.length > 3 && <div className="mt-0.5 text-[10px] text-white/50">+{ev.length - 3} more</div>}
              </button>
            )
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

export function EventRow({ e, showDate, onDelete }: { e: CalEvent; showDate?: boolean; onDelete?: () => void }) {
  const today = isoDay(new Date())
  const soon = e.day === today && e.time && e.time > new Date().toTimeString().slice(0, 5)
  const color = e.source === 'google' ? 'bg-sky-400' : 'bg-rose-400'
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }}
      className="chip group flex items-center gap-3 rounded-2xl px-3.5 py-2.5">
      <div className="w-12 shrink-0 text-[11.5px] font-medium leading-tight text-white/55 num">
        {showDate && e.day !== today ? new Date(e.day + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : e.time || 'All day'}
        {showDate && e.day !== today && e.time && <div className="text-white/35">{e.time}</div>}
      </div>
      <span className={`h-8 w-[3px] shrink-0 rounded-full ${color} shadow-[0_0_10px_currentColor]`} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-semibold">{e.title}</div>
        <div className="flex items-center gap-1 truncate text-[11px] text-white/50">
          {e.location && <MapPin size={10} />}{e.location || e.note || (e.source === 'google' ? 'Google Calendar' : e.source === 'demo' ? 'Example event' : 'My calendar')}
        </div>
      </div>
      {soon && <span className="rounded-full bg-rose-400/20 px-2 py-0.5 text-[10px] font-bold text-rose-200 ring-1 ring-rose-300/30">Today</span>}
      {onDelete && e.source === 'local' && <button onClick={onDelete} className="text-[11px] text-white/40 opacity-0 transition group-hover:opacity-100 hover:text-rose-300">Delete</button>}
      {e.url && <a href={e.url} target="_blank" className="text-[11px] text-sky-300/80 hover:text-sky-200">Open</a>}
    </motion.div>
  )
}
