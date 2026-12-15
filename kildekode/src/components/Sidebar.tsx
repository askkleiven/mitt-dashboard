import { motion } from 'framer-motion'
import { Activity, BarChart3, Bell, CalendarDays, CandlestickChart, Clapperboard, Cloud, Inbox, LayoutDashboard, Search, Settings, Wallet } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useDash } from '../lib/data'
import { useTheme } from '../lib/theme'
import { useUI } from '../lib/ui'
import { JarvisOrb } from './Orb'
import { WEB } from '../lib/env'
import { AnimatePresence } from 'framer-motion'
import { MoreHorizontal, X } from 'lucide-react'

export type Page = 'jarvis' | 'dashboard' | 'analytics' | 'schedule' | 'markets' | 'finance' | 'media' | 'inbox' | 'onedrive' | 'activity' | 'settings' | 'notifications'

const MAIN: { id: Page; label: string; icon: ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={18} /> },
  { id: 'jarvis', label: 'JARVIS HQ', icon: <JarvisOrb size={18} /> },
  { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={18} /> },
  { id: 'schedule', label: 'Schedule', icon: <CalendarDays size={18} /> },
  { id: 'markets', label: 'Markets', icon: <CandlestickChart size={18} /> },
  { id: 'finance', label: 'Finance', icon: <Wallet size={18} /> },
]
const WORK: { id: Page; label: string; icon: ReactNode }[] = [
  { id: 'media', label: 'Media', icon: <Clapperboard size={18} /> },
  { id: 'inbox', label: 'Inbox', icon: <Inbox size={18} /> },
  ...(WEB ? [] : [{ id: 'onedrive' as Page, label: 'OneDrive', icon: <Cloud size={18} /> }]),
  { id: 'activity', label: 'Activity', icon: <Activity size={18} /> },
]
const SYS: { id: Page; label: string; icon: ReactNode }[] = [
  { id: 'settings', label: 'Settings', icon: <Settings size={18} /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell size={18} /> },
]
export const ALL_PAGES = [...MAIN, ...WORK, ...SYS]

export function useNotificationCount() {
  const d = useDash()
  const today = new Date().toISOString().slice(0, 10)
  return d.mail.unread + d.events.filter((e) => e.day === today).length
}

export function Sidebar({ page, go }: { page: Page; go: (p: Page) => void }) {
  const d = useDash(), { name } = useTheme()
  const notif = useNotificationCount()
  const [q, setQ] = useState('')
  const { openJarvis } = useUI()
  const badges: Partial<Record<Page, number>> = { inbox: d.mail.unread, notifications: notif }

  const Item = ({ id, label, icon }: { id: Page; label: string; icon: ReactNode }) => {
    const on = page === id
    return (
      <button onClick={() => go(id)} className={`group relative flex w-full items-center gap-3 rounded-2xl px-3.5 py-2 text-left [@media(min-height:860px)]:py-2.5 text-[13.5px] font-medium transition-colors ${on ? 'text-white' : 'text-white/60 hover:text-white'}`}>
        {on && (
          <motion.span layoutId="nav-active" className="absolute inset-0 rounded-2xl border border-white/15 bg-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,.18),0_8px_24px_-8px_rgba(0,0,0,.5)]"
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}>
            <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-rose-400 shadow-[0_0_12px_rgba(251,113,133,.9)]" />
          </motion.span>
        )}
        {!on && <span className="absolute inset-0 rounded-2xl bg-white/0 transition-colors group-hover:bg-white/[0.05]" />}
        <span className={`relative ${on ? 'text-rose-300' : ''}`}>{icon}</span>
        <span className="relative">{label}</span>
        {!!badges[id] && <span className="relative ml-auto rounded-full bg-rose-500 px-1.5 py-px text-[10px] font-bold text-white shadow-[0_0_12px_rgba(244,63,94,.6)]">{badges[id]}</span>}
      </button>
    )
  }
  const Label = ({ children }: { children: ReactNode }) => <div className="px-3.5 pb-1.5 pt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/35">{children}</div>

  return (
    <motion.aside initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="glass hidden w-[250px] shrink-0 flex-col p-3.5 lg:flex">
      <div className="flex items-center gap-3 px-2 pb-4 pt-1.5">
        <div className="relative h-9 w-9 rounded-full bg-[radial-gradient(circle_at_30%_30%,#fff,#fb7185_45%,#9f1239)] shadow-[0_0_24px_rgba(251,113,133,.55)]" />
        <div>
          <div className="text-[14px] font-bold tracking-tight">Glassy</div>
          <div className="text-[11px] text-white/50">Personal dashboard</div>
        </div>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const t = q.trim(); if (!t) return; const m = ALL_PAGES.find((p) => p.label.toLowerCase().startsWith(t.toLowerCase())); if (m) go(m.id); else openJarvis(t); setQ('') }}
        className="chip flex items-center gap-2 rounded-2xl px-3 py-2 text-white/50">
        <Search size={15} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or ask JARVIS" className="w-full bg-transparent text-[13px] text-white outline-none placeholder:text-white/40" />
        <kbd className="rounded-md bg-white/10 px-1.5 text-[10px] text-white/50">⏎</kbd>
      </form>
      <div className="scroll-area -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        <Label>Main</Label>
        <nav className="space-y-0.5">{MAIN.map((i) => <Item key={i.id} {...i} />)}</nav>
        <Label>Workspace</Label>
        <nav className="space-y-0.5">{WORK.map((i) => <Item key={i.id} {...i} />)}</nav>
        <Label>System</Label>
        <nav className="space-y-0.5">{SYS.map((i) => <Item key={i.id} {...i} />)}</nav>
      </div>
      <button onClick={() => go('settings')} className="chip mt-2 flex shrink-0 items-center gap-3 rounded-2xl p-2.5 text-left transition hover:bg-white/10">
        <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-rose-300 to-rose-600 text-sm font-bold">{(name || d.yt.channel || '?').charAt(0).toUpperCase()}</div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold">{name || 'Set your name'}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-white/50">
            <span className={`h-1.5 w-1.5 rounded-full ${d.google.loggedIn ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-300'}`} />
            {d.google.loggedIn ? 'Google connected' : 'Not connected'}
          </div>
        </div>
      </button>
    </motion.aside>
  )
}

/** Bottom tab bar for phones (the sidebar is hidden below 1024 px). */
export function MobileNav({ page, go }: { page: Page; go: (p: Page) => void }) {
  const d = useDash()
  const notif = useNotificationCount()
  const [more, setMore] = useState(false)
  const tabs: { id: Page; label: string; icon: ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: 'Home', icon: <LayoutDashboard size={20} /> },
    { id: 'analytics', label: 'Analytics', icon: <BarChart3 size={20} /> },
    { id: 'schedule', label: 'Schedule', icon: <CalendarDays size={20} /> },
    { id: 'inbox', label: 'Inbox', icon: <Inbox size={20} />, badge: d.mail.unread },
  ]
  const inTabs = tabs.some((t) => t.id === page)
  const rest = ALL_PAGES.filter((p) => !tabs.some((t) => t.id === p.id))
  const pick = (p: Page) => { setMore(false); go(p) }
  return (
    <>
      <AnimatePresence>
        {more && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMore(false)} />
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}
              className="glass glass-strong fixed inset-x-3 bottom-[calc(80px+env(safe-area-inset-bottom))] z-50 !bg-[#120f18]/[0.97] p-3 lg:hidden">
              <div className="mb-1 flex items-center px-2 pb-1 pt-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">More</div>
                <button onClick={() => setMore(false)} className="chip ml-auto grid h-7 w-7 place-items-center rounded-full"><X size={13} /></button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {rest.map((p) => (
                  <button key={p.id} onClick={() => pick(p.id)} className={`relative flex flex-col items-center gap-1.5 rounded-2xl py-3 text-[12px] font-medium ${page === p.id ? 'bg-white/[0.12] text-white ring-1 ring-white/15' : 'text-white/65'}`}>
                    <span className={page === p.id ? 'text-rose-300' : ''}>{p.icon}</span>{p.label}
                    {p.id === 'notifications' && notif > 0 && <span className="absolute right-3 top-2 rounded-full bg-rose-500 px-1.5 text-[10px] font-bold">{notif}</span>}
                  </button>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <nav className="glass glass-strong fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 grid grid-cols-5 !rounded-[26px] !bg-[#120f18]/[0.9] p-1.5 lg:hidden">
        {[...tabs, { id: 'more' as const, label: 'More', icon: <MoreHorizontal size={20} />, badge: 0 }].map((t) => {
          const on = t.id === 'more' ? more || !inTabs : page === t.id && !more
          return (
            <button key={t.id} onClick={() => (t.id === 'more' ? setMore(!more) : pick(t.id))} className={`relative flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[10.5px] font-medium ${on ? 'text-white' : 'text-white/55'}`}>
              {on && <motion.span layoutId="tab-active" className="absolute inset-0 rounded-[20px] bg-white/[0.12] ring-1 ring-white/15" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span className={`relative ${on ? 'text-rose-300' : ''}`}>{t.icon}</span>
              <span className="relative">{t.label}</span>
              {!!t.badge && <span className="absolute right-[18%] top-1 rounded-full bg-rose-500 px-1.5 text-[9.5px] font-bold text-white">{t.badge}</span>}
            </button>
          )
        })}
      </nav>
    </>
  )
}
