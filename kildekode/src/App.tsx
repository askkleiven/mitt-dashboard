import { AnimatePresence, motion } from 'framer-motion'
import { Plus, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sidebar, MobileNav, ALL_PAGES, type Page } from './components/Sidebar'
import { useDash } from './lib/data'
import { TINTS, useTheme } from './lib/theme'
import { isoDay, marketOpen, tzParts } from './lib/format'
import { useNow } from './components/Clock'
import { Dashboard } from './pages/Dashboard'
import { Analytics } from './pages/Analytics'
import { Schedule } from './pages/Schedule'
import { Markets } from './pages/Markets'
import { Finance } from './pages/Finance'
import { Settings } from './pages/Settings'
import { ActivityPage, InboxPage, Media, Notifications } from './pages/Other'
import { StockDetail } from './components/StockDetail'
import { OneDriveProvider } from './lib/onedrive'
import { OneDrivePage } from './pages/OneDrive'
import { VoiceAsk } from './components/VoiceAsk'
import { UpdatePill } from './components/Update'
import { JarvisHQ } from './pages/JarvisHQ'

function Background() {
  const { tint } = useTheme()
  const [a, b, c] = TINTS[tint].orbs
  const orb = 'absolute rounded-full blur-[110px] transition-colors duration-1000'
  return (
    <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden bg-[radial-gradient(120%_90%_at_10%_0%,#141428_0%,#0a0a14_45%,#06060b_100%)]">
      <motion.div className={orb} style={{ background: a, width: 620, height: 620, left: -160, top: -120, opacity: 0.38 }} animate={{ x: [0, 60, 0], y: [0, 40, 0] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className={orb} style={{ background: b, width: 520, height: 520, right: -80, top: 160, opacity: 0.3 }} animate={{ x: [0, -50, 0], y: [0, 60, 0] }} transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }} />
      <motion.div className={orb} style={{ background: c, width: 560, height: 560, left: '35%', bottom: -260, opacity: 0.32 }} animate={{ x: [0, 40, 0], y: [0, -40, 0] }} transition={{ duration: 30, repeat: Infinity, ease: 'easeInOut' }} />
      <div className="absolute inset-0 opacity-[0.035] [background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22160%22><filter id=%22n%22><feTurbulence type=%22fractalNoise%22 baseFrequency=%22.9%22/></filter><rect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23n)%22/></svg>')]" />
    </div>
  )
}

function TopBar({ page, go }: { page: Page; go: (p: Page) => void }) {
  const { name } = useTheme(), d = useDash()
  const now = useNow(30000)
  const h = tzParts('Europe/Oslo', now).h
  const greet = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
  const today = isoDay(now)
  const evToday = d.events.filter((e) => e.day === today).length
  const nyse = marketOpen('America/New_York', 570, 960)
  const [spin, setSpin] = useState(false)
  const title = page === 'dashboard' ? `${greet}${name ? ', ' + name : ''}` : ALL_PAGES.find((p) => p.id === page)?.label
  return (
    <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-3 lg:mb-6">
      <div>
        <AnimatePresence mode="wait">
          <motion.h1 key={title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}
            className="text-[25px] font-semibold tracking-[-0.03em] lg:text-[30px]">{title}</motion.h1>
        </AnimatePresence>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-white/60">
          <span>{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</span><span className="text-white/25">·</span>
          <span>{evToday} event{evToday === 1 ? '' : 's'} today</span><span className="text-white/25">·</span>
          <span>{d.mail.unread} unread</span><span className="text-white/25">·</span>
          <span className="inline-flex items-center gap-1.5"><span className={`h-1.5 w-1.5 rounded-full ${nyse ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-white/30'}`} />NYSE {nyse ? 'open' : 'closed'}</span>
        </div>
      </div>
      <div className="ml-auto flex gap-2.5 max-sm:hidden">
        <UpdatePill />
        <motion.button whileTap={{ scale: 0.95 }} onClick={() => go('jarvis')}
          className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-gradient-to-r from-amber-400/20 to-orange-500/20 px-4 py-2 text-[13px] font-semibold text-amber-100 shadow-[0_0_24px_-8px_rgba(251,146,60,.8)] hover:from-amber-400/30 hover:to-orange-500/30">
          <span className="h-3.5 w-3.5 rounded-full bg-[radial-gradient(circle_at_35%_30%,#fff3d6,#ffb45a_50%,#c2410c)] shadow-[0_0_10px_#fb923c]" />JARVIS HQ
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} onClick={async () => { setSpin(true); await d.actions.refresh().catch(() => {}); setTimeout(() => setSpin(false), 1200) }}
          className="glass inline-flex items-center gap-2 !rounded-full px-4 py-2 text-[13px] font-medium hover:bg-white/10">
          <motion.span animate={spin ? { rotate: 360 } : { rotate: 0 }} transition={spin ? { repeat: Infinity, duration: 0.8, ease: 'linear' } : { duration: 0 }}><RefreshCw size={15} /></motion.span>Refresh
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} onClick={() => go('schedule')} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-zinc-900 shadow-[0_10px_30px_-10px_rgba(255,255,255,.5)] hover:bg-white/90">
          <Plus size={15} />New event
        </motion.button>
      </div>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="grid grid-cols-12 gap-5">
      {[8, 4, 3, 3, 3, 3].map((s, i) => <div key={i} className={`shimmer rounded-[22px] ${i < 2 ? 'h-[300px]' : 'h-[176px]'}`} style={{ gridColumn: `span ${s}` }} />)}
    </div>
  )
}

export default function App() {
  const d = useDash()
  // the app opens in the dashboard you used last (normal or JARVIS HQ)
  const [page, setPage] = useState<Page>(() => (location.hash.slice(1) as Page) || (localStorage.getItem('gd.mode') === 'jarvis' ? 'jarvis' : 'dashboard'))
  useEffect(() => { history.replaceState(null, '', '#' + page); localStorage.setItem('gd.mode', page === 'jarvis' ? 'jarvis' : 'normal') }, [page])
  const go = (p: Page) => { setPage(p); document.getElementById('main')?.scrollTo({ top: 0 }) }
  if (page === 'jarvis') return (
    <OneDriveProvider>
      <JarvisHQ back={() => go('dashboard')} goSettings={() => go('settings')} />
      <VoiceAsk hidden goSettings={() => go('settings')} />
    </OneDriveProvider>
  )
  const view = {
    jarvis: null, dashboard: <Dashboard go={go} />, analytics: <Analytics />, schedule: <Schedule />, markets: <Markets />, finance: <Finance />,
    media: <Media />, inbox: <InboxPage />, onedrive: <OneDrivePage />, activity: <ActivityPage />, settings: <Settings />, notifications: <Notifications go={go} />,
  }[page]
  return (
    <OneDriveProvider>
      <Background />
      <div className="relative z-10 flex h-full gap-5 p-3 pt-[max(12px,env(safe-area-inset-top))] lg:p-5">
        <Sidebar page={page} go={go} />
        <main id="main" className="scroll-area min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-1 pb-[calc(170px+env(safe-area-inset-bottom))] pt-2 lg:pb-28">
          <TopBar page={page} go={go} />
          {d.loading ? <Skeleton /> : (
            <AnimatePresence mode="wait">
              <motion.div key={page} initial={{ opacity: 0, y: 14, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} exit={{ opacity: 0, y: -10, filter: 'blur(6px)' }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
                {view}
              </motion.div>
            </AnimatePresence>
          )}
        </main>
      </div>
      <MobileNav page={page} go={go} />
      <StockDetail />
      <VoiceAsk goSettings={() => go('settings')} />
    </OneDriveProvider>
  )
}
