import { CandlestickChart, Mail, Users, Eye } from 'lucide-react'
import { useDash } from '../lib/data'
import { compact, fmt } from '../lib/format'
import { StatCard } from '../components/StatCard'
import { CalendarCard, ClockCard, HeroCard, InboxCard, StocksCard, UploadsCard } from '../components/Widgets'
import type { Page } from '../components/Sidebar'
import { useUI } from '../lib/ui'
import { OneDriveCard } from './OneDrive'
import { WEB } from '../lib/env'

export function Dashboard({ go }: { go: (p: Page) => void }) {
  const { yt, mail, stocks } = useDash()
  const lead = stocks.list.find((s) => s.symbol === 'NVDA') || stocks.list[0]
  const { openStock } = useUI()
  return (
    <div className="grid grid-cols-12 gap-5">
      <HeroCard go={go} delay={0.05} />
      <CalendarCard go={go} delay={0.12} className="col-span-12 xl:col-span-4 xl:row-span-2" />
      <ClockCard delay={0.18} className="col-span-12 xl:col-span-8" />

      <div className="col-span-12 grid grid-cols-2 gap-5 xl:grid-cols-4">
        <StatCard delay={0.22} title="Subscribers" icon={<Users size={17} />} value={yt.subs ?? 0} change={yt.change.subs} sub={`${yt.subsNet28 >= 0 ? '+' : ''}${fmt(yt.subsNet28)} last 28 days`} series={yt.daily.map((d) => d.subs).reduce<number[]>((a, v) => [...a, (a[a.length - 1] ?? 0) + v], [])} demo={!yt.live} />
        <StatCard delay={0.26} title="Views · 28 days" icon={<Eye size={17} />} value={yt.views28} format={compact} change={yt.change.views} sub={`${compact(yt.views)} all time`} series={yt.daily.map((d) => d.views)} demo={!yt.live} />
        <StatCard onClick={() => lead && openStock(lead.symbol)} delay={0.3} accent title={lead ? lead.name : 'Markets'} icon={<CandlestickChart size={17} />} value={lead?.price ?? 0} format={(n) => (lead?.currency === 'NOK' ? '' : '$') + fmt(n, 2)} change={lead?.changePct} sub={lead ? `${lead.change >= 0 ? '+' : ''}${fmt(lead.change, 2)} today` : ''} series={lead?.series} demo={!stocks.live} />
        <StatCard delay={0.34} title="Unread emails" icon={<Mail size={17} />} value={mail.unread} sub={mail.list[0] ? `Latest: ${mail.list[0].from}` : 'Inbox'} demo={!mail.live} />
      </div>

      <StocksCard go={go} delay={0.38} className="col-span-12 lg:col-span-6 2xl:col-span-4" />
      <InboxCard go={go} delay={0.42} className="col-span-12 lg:col-span-6 2xl:col-span-4" />
      {!WEB && <OneDriveCard go={go} delay={0.44} className="col-span-12 lg:col-span-6 2xl:col-span-4" />}
      <UploadsCard go={go} delay={0.46} className={`col-span-12 lg:col-span-6 ${WEB ? '2xl:col-span-4' : '2xl:col-span-12'}`} />
    </div>
  )
}
