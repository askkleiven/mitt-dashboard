import { AnimatePresence } from 'framer-motion'
import { CalendarPlus } from 'lucide-react'
import { useState } from 'react'
import { useDash } from '../lib/data'
import { isoDay } from '../lib/format'
import { CardTitle, Glass } from '../components/Glass'
import { EventRow, MonthGrid } from '../components/Calendar'

export function Schedule() {
  const { events, actions, google } = useDash()
  const [sel, setSel] = useState(isoDay(new Date()))
  const [form, setForm] = useState({ title: '', time: '', note: '' })
  const [busy, setBusy] = useState(false)
  const day = events.filter((e) => e.day === sel)
  const upcoming = events.filter((e) => e.day >= isoDay(new Date())).slice(0, 8)
  return (
    <div className="grid grid-cols-12 gap-5">
      <Glass hover={false} delay={0.05} className="col-span-12 p-6 xl:col-span-8">
        <MonthGrid big events={events} selected={sel} onSelect={setSel} />
        <div className="mt-4 flex gap-4 text-[11.5px] text-white/50">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" />My calendar</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-400" />Google Calendar</span>
        </div>
      </Glass>
      <div className="col-span-12 space-y-5 xl:col-span-4">
        <Glass hover={false} delay={0.1} className="p-5">
          <CardTitle>{new Date(sel + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</CardTitle>
          <div className="space-y-2"><AnimatePresence mode="popLayout">{day.length ? day.map((e) => <EventRow key={e.id} e={e} onDelete={() => actions.deleteEvent(e.id)} />) : <div className="py-3 text-center text-[12.5px] text-white/45">No events this day.</div>}</AnimatePresence></div>
        </Glass>
        <Glass hover={false} delay={0.15} className="p-5">
          <CardTitle icon={<CalendarPlus size={15} />}>New event</CardTitle>
          <form className="space-y-3" onSubmit={async (e) => {
            e.preventDefault(); if (!form.title.trim()) return
            setBusy(true); try { await actions.addEvent({ title: form.title.trim(), day: sel, time: form.time, note: form.note }); setForm({ title: '', time: '', note: '' }) } finally { setBusy(false) }
          }}>
            <input className="field" placeholder="Title, e.g. Record 3 Shorts" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} />
            <div className="flex gap-3">
              <input className="field" type="date" value={sel} onChange={(e) => e.target.value && setSel(e.target.value)} />
              <input className="field" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
            </div>
            <textarea className="field min-h-[70px]" placeholder="Note (optional)" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={500} />
            <button disabled={busy} className="w-full rounded-full bg-gradient-to-r from-rose-400 to-rose-600 py-2.5 text-[13px] font-semibold shadow-[0_10px_30px_-10px_rgba(244,63,94,.8)] transition hover:brightness-110 disabled:opacity-60">Save event</button>
          </form>
          <p className="mt-3 text-[11.5px] text-white/45">{google.access.calendar ? 'Google Calendar events show in blue (read-only).' : 'Your own events are saved on this PC. Connect Google in Settings to also see Google Calendar.'}</p>
        </Glass>
        <Glass hover={false} delay={0.2} className="p-5">
          <CardTitle>Upcoming</CardTitle>
          <div className="space-y-2">{upcoming.map((e) => <EventRow key={e.id} e={e} showDate />)}</div>
        </Glass>
      </div>
    </div>
  )
}
