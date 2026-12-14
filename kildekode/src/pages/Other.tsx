import { AnimatePresence, motion } from 'framer-motion'
import { Bell, CalendarDays, Eye, Heart, Mail, MessageCircle, TrendingDown, TrendingUp, MonitorPlay as Youtube } from 'lucide-react'
import type { ReactNode } from 'react'
import { useDash } from '../lib/data'
import { ago, compact, fmt, isoDay } from '../lib/format'
import { CardTitle, DemoTag, Glass } from '../components/Glass'
import { MailRow } from '../components/Widgets'
import { Thumb } from '../components/Media'
import type { Page } from '../components/Sidebar'

export function Media() {
  const { yt } = useDash()
  return (
    <div className="grid grid-cols-2 gap-5 lg:grid-cols-3 2xl:grid-cols-4">
      {yt.list.map((v, i) => (
        <Glass key={v.id} delay={i * 0.04} className="overflow-hidden p-3">
          <a href={v.id.startsWith('demo') ? undefined : `https://youtube.com/watch?v=${v.id}`} target="_blank">
            <Thumb v={v} className="aspect-video rounded-2xl" />
            <div className="px-1.5 pb-1 pt-3">
              <div className="line-clamp-2 min-h-[38px] text-[13.5px] font-semibold">{v.title}</div>
              <div className="mt-2 flex items-center gap-3 text-[11.5px] text-white/55">
                <span className="flex items-center gap-1"><Eye size={12} />{compact(v.views)}</span>
                <span className="flex items-center gap-1"><Heart size={12} />{compact(v.likes)}</span>
                <span className="flex items-center gap-1"><MessageCircle size={12} />{v.comments}</span>
                <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{v.type}</span>
              </div>
            </div>
          </a>
        </Glass>
      ))}
    </div>
  )
}

export function InboxPage() {
  const { mail, google } = useDash()
  return (
    <Glass hover={false} delay={0.05} className="p-6">
      <CardTitle icon={<Mail size={15} />} right={<><DemoTag show={!mail.live} /><a href="https://mail.google.com" target="_blank" className="chip rounded-full px-3 py-1 text-[11.5px] hover:bg-white/15">Open Gmail ↗</a></>}>Inbox · {mail.unread} unread</CardTitle>
      {!mail.live && <p className="mb-3 text-[12.5px] text-amber-100/80">{mail.error || (google.loggedIn ? 'Fetching email… (or Gmail access missing — log in again and tick Gmail)' : 'Example emails. Connect Google in Settings to see your real inbox.')}</p>}
      <div className="divide-y divide-white/[0.06]">{mail.list.map((m) => <MailRow key={m.id} m={m} full />)}</div>
    </Glass>
  )
}

type Item = { id: string; icon: ReactNode; tone: string; title: string; sub: string; ts: number }
function useFeed(): Item[] {
  const { yt, mail, stocks, events } = useDash()
  const items: Item[] = []
  yt.list.slice(0, 4).forEach((v, i) => items.push({ id: 'v' + v.id, icon: <Youtube size={15} />, tone: 'from-rose-400 to-rose-600', title: `“${v.title}” has ${compact(v.views)} views`, sub: `${v.type} · published ${v.published}`, ts: Date.parse(v.published + 'T12:00') / 1000 - i }))
  mail.list.slice(0, 5).forEach((m) => items.push({ id: 'm' + m.id, icon: <Mail size={15} />, tone: 'from-sky-400 to-indigo-500', title: `${m.from}: ${m.subject}`, sub: m.snippet, ts: m.ts }))
  stocks.list.filter((s) => Math.abs(s.changePct) > 0.8).forEach((s) => items.push({ id: 's' + s.symbol, icon: s.changePct > 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />, tone: s.changePct > 0 ? 'from-emerald-400 to-teal-500' : 'from-rose-400 to-orange-500', title: `${s.name} ${s.changePct > 0 ? 'up' : 'down'} ${fmt(Math.abs(s.changePct), 1)}% today`, sub: `${s.symbol} at ${fmt(s.price, 2)} ${s.currency}`, ts: Date.now() / 1000 - 600 }))
  const today = isoDay(new Date())
  events.filter((e) => e.day === today).forEach((e) => items.push({ id: 'e' + e.id, icon: <CalendarDays size={15} />, tone: 'from-violet-400 to-fuchsia-500', title: `Today${e.time ? ' at ' + e.time : ''}: ${e.title}`, sub: e.location || e.note || 'Calendar', ts: Date.now() / 1000 - 60 }))
  return items.sort((a, b) => b.ts - a.ts)
}

export function ActivityPage() {
  const feed = useFeed()
  return (
    <Glass hover={false} delay={0.05} className="p-6">
      <CardTitle>Activity</CardTitle>
      <div className="relative space-y-1 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-white/10">
        {feed.map((f, i) => (
          <motion.div key={f.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="relative flex gap-4 rounded-2xl p-2 hover:bg-white/[0.04]">
            <div className={`z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br ${f.tone} shadow-lg`}>{f.icon}</div>
            <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{f.title}</div><div className="truncate text-[11.5px] text-white/50">{f.sub}</div></div>
            <div className="shrink-0 text-[11px] text-white/40">{ago(f.ts)}</div>
          </motion.div>
        ))}
      </div>
    </Glass>
  )
}

export function Notifications({ go }: { go: (p: Page) => void }) {
  const { mail, events } = useDash()
  const today = isoDay(new Date())
  const list = [
    ...events.filter((e) => e.day === today).map((e) => ({ id: e.id, icon: <CalendarDays size={15} />, title: e.title, sub: `Today ${e.time || 'all day'}`, page: 'schedule' as Page })),
    ...mail.list.filter((m) => m.unread).map((m) => ({ id: m.id, icon: <Mail size={15} />, title: m.subject, sub: `Unread from ${m.from}`, page: 'inbox' as Page })),
  ]
  return (
    <Glass hover={false} delay={0.05} className="p-6">
      <CardTitle icon={<Bell size={15} />}>Notifications · {list.length}</CardTitle>
      <AnimatePresence>
        {list.length ? list.map((n, i) => (
          <motion.button key={n.id} onClick={() => go(n.page)} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            className="chip mb-2 flex w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-white/10">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-rose-400/20 text-rose-200">{n.icon}</span>
            <div className="min-w-0"><div className="truncate text-[13px] font-semibold">{n.title}</div><div className="text-[11.5px] text-white/50">{n.sub}</div></div>
          </motion.button>
        )) : <div className="py-8 text-center text-white/45">You're all caught up ✨</div>}
      </AnimatePresence>
    </Glass>
  )
}
