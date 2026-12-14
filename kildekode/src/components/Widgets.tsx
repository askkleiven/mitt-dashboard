import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Clock3, Eye, Inbox as InboxIcon, Mail as MailIcon, Plus, TrendingUp, MonitorPlay as Youtube } from 'lucide-react'
import { useState } from 'react'
import { useDash, type Mail, type Stock } from '../lib/data'
import { ago, compact, duration, fmt, isoDay } from '../lib/format'
import { Badge, CardTitle, DemoTag, Glass } from './Glass'
import { Sparkline } from './Sparkline'
import { Thumb } from './Media'
import { EventRow, MonthGrid } from './Calendar'
import { AnalogClock, ZONES, ZoneRow, tzOffsetHours } from './Clock'
import { AnimatedNumber } from './AnimatedNumber'
import type { Page } from './Sidebar'
import { useUI } from '../lib/ui'

/* ---------- hero (the "your studio is on a roll" card) ---------- */
export function HeroCard({ go, delay = 0 }: { go: (p: Page) => void; delay?: number }) {
  const { yt } = useDash()
  const subs = yt.subs ?? 0
  const goal = subs < 1000 ? 1000 : subs < 10000 ? 10000 : subs < 100000 ? 100000 : 1000000
  const p = Math.min(100, (subs / goal) * 100)
  const word = (yt.change.views ?? 0) >= 0 ? 'roll' : 'mission'
  const R = 70, C = 2 * Math.PI * R
  const orbit = yt.list.slice(0, 6)
  return (
    <Glass accent delay={delay} className="col-span-12 flex min-h-[300px] gap-6 overflow-hidden p-7 xl:col-span-8">
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11.5px] font-medium ring-1 ring-white/25"><Youtube size={13} />{yt.channel} · {yt.videos} videos</span>
          <DemoTag show={!yt.live} />
        </div>
        <h2 className="mt-5 text-[34px] font-semibold leading-[1.08] tracking-[-0.03em]">
          Your channel is <span className="whitespace-nowrap">on a <span className="serif rounded-lg bg-white/15 px-2 text-[40px]">{word}</span></span><br />this week
        </h2>
        <p className="mt-3 max-w-md text-[13.5px] text-white/80">
          {compact(yt.views28)} views in the last 28 days{yt.change.views != null && <> ({yt.change.views >= 0 ? '+' : ''}{fmt(yt.change.views, 1)}%)</>} and {yt.subsNet28 >= 0 ? '+' : ''}{fmt(yt.subsNet28)} new subscribers.
        </p>
        <div className="mt-5 flex divide-x divide-white/25">
          {[[compact(yt.views28), 'views · 28d'], [fmt(yt.watchHours28), 'watch hours'], [duration(yt.avgDuration), 'avg. view']].map(([v, l], i) => (
            <div key={i} className="px-5 first:pl-0"><div className="num text-[24px] font-bold">{v}</div><div className="text-[11px] text-white/70">{l}</div></div>
          ))}
        </div>
        <div className="mt-auto flex gap-2.5 pt-6">
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => go('analytics')} className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-rose-600 shadow-lg">View analytics <ArrowUpRight size={15} /></motion.button>
          <motion.button whileTap={{ scale: 0.96 }} onClick={() => go('schedule')} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold ring-1 ring-white/50 hover:bg-white/10"><Plus size={15} /> Plan upload</motion.button>
        </div>
      </div>
      <div className="relative hidden w-[260px] shrink-0 place-items-center md:grid">
        <svg width="190" height="190" viewBox="0 0 190 190" className="-rotate-90">
          <circle cx="95" cy="95" r={R} fill="none" stroke="rgba(255,255,255,.2)" strokeWidth="9" />
          <motion.circle cx="95" cy="95" r={R} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeDasharray={C}
            initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - p / 100) }} transition={{ duration: 1.6, delay: delay + 0.3, ease: [0.22, 1, 0.36, 1] }}
            style={{ filter: 'drop-shadow(0 0 8px rgba(255,255,255,.6))' }} />
        </svg>
        <div className="absolute text-center">
          <div className="num text-[38px] font-extrabold leading-none"><AnimatedNumber value={p} format={(n) => fmt(n, p < 10 ? 1 : 0) + '%'} /></div>
          <div className="mt-1 text-[11px] text-white/75">to {compact(goal)} subs</div>
        </div>
        {orbit.map((v, i) => {
          const a = (i / orbit.length) * 2 * Math.PI - Math.PI / 2
          return (
            <motion.a key={v.id} href={v.id.startsWith('demo') ? undefined : `https://youtube.com/watch?v=${v.id}`} target="_blank" title={v.title}
              initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: delay + 0.5 + i * 0.08, duration: 0.5, ease: [0.34, 1.56, 0.64, 1] }}
              whileHover={{ scale: 1.18 }}
              className="absolute h-11 w-11 overflow-hidden rounded-full ring-[3px] ring-white/90 shadow-xl"
              style={{ left: `calc(50% + ${112 * Math.cos(a) - 22}px)`, top: `calc(50% + ${112 * Math.sin(a) - 22}px)` }}>
              <Thumb v={v} className="h-full w-full" />
            </motion.a>
          )
        })}
      </div>
    </Glass>
  )
}

/* ---------- calendar card (right side) ---------- */
export function CalendarCard({ go, delay = 0, className = '' }: { go: (p: Page) => void; delay?: number; className?: string }) {
  const { events } = useDash()
  const [sel, setSel] = useState(isoDay(new Date()))
  const now = new Date(), today = isoDay(now)
  const upcoming = events.filter((e) => e.day > today || (e.day === today && (!e.time || e.time >= now.toTimeString().slice(0, 5))))
  const list = sel === today ? upcoming.slice(0, 3) : events.filter((e) => e.day === sel)
  return (
    <Glass hover={false} delay={delay} className={`flex flex-col p-5 ${className}`}>
      <div className="flex items-center gap-3">
        <div className="num bg-gradient-to-br from-rose-300 to-rose-500 bg-clip-text text-[52px] font-light leading-none tracking-[-0.06em] text-transparent">{String(now.getDate()).padStart(2, '0')}</div>
        <div>
          <div className="text-[16px] font-semibold">{now.toLocaleDateString('en-GB', { weekday: 'long' })}</div>
          <div className="text-[12px] text-white/55">{now.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} · {(() => { const n = events.filter((e) => e.day === today).length; return `${n} event${n === 1 ? '' : 's'}` })()}</div>
        </div>
        <button onClick={() => go('schedule')} className="chip ml-auto grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"><Plus size={16} /></button>
      </div>
      <div className="chip mt-4 rounded-2xl p-3"><MonthGrid events={events} selected={sel} onSelect={setSel} /></div>
      <div className="mb-2 mt-4 flex items-center text-[12px] font-semibold uppercase tracking-wider text-white/45">
        {sel === today ? 'Upcoming' : new Date(sel + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}
      </div>
      <div className="space-y-2">
        <AnimatePresence mode="popLayout">
          {list.length ? list.map((e) => <EventRow key={e.id} e={e} showDate={sel === today} />) : <div className="py-4 text-center text-[12.5px] text-white/45">Nothing planned.</div>}
        </AnimatePresence>
      </div>
    </Glass>
  )
}

/* ---------- clock + time zones ---------- */
export function ClockCard({ delay = 0, className = '' }: { delay?: number; className?: string }) {
  const diff = tzOffsetHours('Europe/Oslo', 'America/New_York')
  return (
    <Glass hover={false} delay={delay} className={`p-6 ${className}`}>
      <CardTitle icon={<Clock3 size={15} />} right={<span className="text-[11.5px] text-white/50">New York is {diff}h behind Oslo</span>}>World clock</CardTitle>
      <div className="flex flex-col items-center gap-6 md:flex-row">
        <div className="relative">
          <AnalogClock tz="Europe/Oslo" size={210} />
          <div className="absolute inset-x-0 -bottom-1 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">Oslo</div>
        </div>
        <div className="w-full flex-1 space-y-3">{ZONES.map((z) => <ZoneRow key={z.tz} z={z} />)}</div>
      </div>
    </Glass>
  )
}

/* ---------- stocks ---------- */
export function StockRow({ s }: { s: Stock }) {
  const up = s.changePct >= 0
  const { openStock } = useUI()
  return (
    <div onClick={() => openStock(s.symbol)} className="flex cursor-pointer items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-white/[0.07]">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl chip text-[11px] font-bold">{s.symbol.replace(/[\^=]/g, '').slice(0, 4)}</div>
      <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{s.name}</div><div className="text-[11px] text-white/45">{s.symbol}</div></div>
      <div className="w-[84px]"><Sparkline data={s.series} width={84} height={30} color={up ? '#34d399' : '#fb7185'} dot={false} /></div>
      <div className="w-[92px] text-right">
        <div className="num text-[13.5px] font-semibold">{fmt(s.price, s.price >= 1000 ? 0 : 2)}</div>
        <div className={`num text-[11.5px] font-semibold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>{up ? '▲' : '▼'} {fmt(Math.abs(s.changePct), 2)}%</div>
      </div>
    </div>
  )
}
export function StocksCard({ go, delay = 0, className = '' }: { go: (p: Page) => void; delay?: number; className?: string }) {
  const { stocks } = useDash()
  return (
    <Glass hover={false} delay={delay} className={`p-5 ${className}`}>
      <CardTitle icon={<TrendingUp size={15} />} right={<><DemoTag show={!stocks.live} /><button onClick={() => go('markets')} className="chip rounded-full px-3 py-1 text-[11.5px] hover:bg-white/15">All</button></>}>Markets</CardTitle>
      <div className="-mx-1">{stocks.list.slice(0, 6).map((s) => <StockRow key={s.symbol} s={s} />)}</div>
    </Glass>
  )
}

/* ---------- inbox ---------- */
export function MailRow({ m, full }: { m: Mail; full?: boolean }) {
  const hue = [...m.from].reduce((a, c) => a + c.charCodeAt(0), 0) % 360
  return (
    <a href={m.url} target="_blank" className="group flex gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-white/[0.06]">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: `linear-gradient(135deg,hsl(${hue} 80% 65%),hsl(${(hue + 40) % 360} 70% 45%))` }}>{m.from.charAt(0).toUpperCase()}</div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {m.unread && <span className="h-2 w-2 shrink-0 rounded-full bg-rose-400 shadow-[0_0_8px_#fb7185]" />}
          <span className={`truncate text-[13px] ${m.unread ? 'font-bold' : 'font-medium text-white/80'}`}>{m.from}</span>
          <span className="ml-auto shrink-0 text-[11px] text-white/45">{ago(m.ts)}</span>
        </div>
        <div className={`truncate text-[12.5px] ${m.unread ? 'font-semibold text-white' : 'text-white/70'}`}>{m.subject}</div>
        {full && <div className="truncate text-[12px] text-white/45">{m.snippet}</div>}
      </div>
    </a>
  )
}
export function InboxCard({ go, delay = 0, className = '' }: { go: (p: Page) => void; delay?: number; className?: string }) {
  const { mail } = useDash()
  return (
    <Glass hover={false} delay={delay} className={`p-5 ${className}`}>
      <CardTitle icon={<MailIcon size={15} />} right={<><DemoTag show={!mail.live} />{mail.unread > 0 && <Badge tone="accent">{mail.unread} unread</Badge>}<button onClick={() => go('inbox')} className="chip rounded-full px-3 py-1 text-[11.5px] hover:bg-white/15">Open</button></>}>Latest emails</CardTitle>
      <div className="-mx-1">{mail.list.length ? mail.list.slice(0, 5).map((m) => <MailRow key={m.id} m={m} />) : <div className="py-6 text-center text-white/45"><InboxIcon className="mx-auto mb-2" />Inbox zero</div>}</div>
    </Glass>
  )
}

/* ---------- latest uploads ---------- */
export function UploadsCard({ go, delay = 0, className = '' }: { go: (p: Page) => void; delay?: number; className?: string }) {
  const { yt } = useDash()
  return (
    <Glass hover={false} delay={delay} className={`p-5 ${className}`}>
      <CardTitle icon={<Youtube size={15} />} right={<button onClick={() => go('media')} className="chip rounded-full px-3 py-1 text-[11.5px] hover:bg-white/15">All</button>}>Latest uploads</CardTitle>
      <div className="grid gap-2.5 2xl:grid-cols-4">
        {yt.list.slice(0, 4).map((v) => (
          <a key={v.id} href={v.id.startsWith('demo') ? undefined : `https://youtube.com/watch?v=${v.id}`} target="_blank" className="flex items-center gap-3 rounded-2xl p-1.5 transition hover:bg-white/[0.06]">
            <Thumb v={v} className="h-12 w-20 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12.5px] font-semibold">{v.title}</div>
              <div className="flex items-center gap-1 text-[11px] text-white/50"><Eye size={11} />{compact(v.views)} · {v.type}</div>
            </div>
          </a>
        ))}
      </div>
    </Glass>
  )
}
