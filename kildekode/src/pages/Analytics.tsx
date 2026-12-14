import { Clock, Eye, Heart, Timer, Users, MonitorPlay as Youtube } from 'lucide-react'
import { useDash } from '../lib/data'
import { compact, duration, fmt } from '../lib/format'
import { CardTitle, DemoTag, Glass } from '../components/Glass'
import { StatCard } from '../components/StatCard'
import { AreaChart } from '../components/Sparkline'
import { Thumb } from '../components/Media'

export function Analytics() {
  const { yt, google } = useDash()
  const cum = yt.daily.map((d) => d.subs).reduce<number[]>((a, v) => [...a, (a[a.length - 1] ?? 0) + v], [])
  return (
    <div className="space-y-5">
      {!yt.live && <Notice>{google.loggedIn ? (yt.error || 'Fetching your YouTube numbers…') : 'Showing example numbers. Connect Google in Settings to see your real channel.'}</Notice>}
      <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
        <StatCard accent delay={0.05} title="Views · 28 days" icon={<Eye size={17} />} value={yt.views28} format={compact} change={yt.change.views} sub="vs previous 28 days" series={yt.daily.map((d) => d.views)} />
        <StatCard delay={0.1} title="Subscribers" icon={<Users size={17} />} value={yt.subs ?? 0} change={yt.change.subs} sub={`${yt.subsNet28 >= 0 ? '+' : ''}${fmt(yt.subsNet28)} in 28 days`} series={cum} />
        <StatCard delay={0.15} title="Watch time" icon={<Clock size={17} />} value={yt.watchHours28} format={(n) => fmt(n) + ' h'} change={yt.change.watch} sub="hours watched · 28 days" />
        <StatCard delay={0.2} title="Avg. view duration" icon={<Timer size={17} />} value={yt.avgDuration} format={duration} change={yt.change.avgDuration} sub="per view · 28 days" />
      </div>
      <Glass hover={false} delay={0.25} className="p-6">
        <CardTitle icon={<Eye size={15} />} right={<><DemoTag show={!yt.live} /><span className="text-[11.5px] text-white/45">YouTube Analytics lags 1–3 days</span></>}>Daily views · last 28 days</CardTitle>
        <AreaChart data={yt.daily.map((d) => d.views)} labels={yt.daily.map((d) => d.day.slice(8, 10) + '.' + d.day.slice(5, 7))} />
      </Glass>
      <Glass hover={false} delay={0.3} className="p-6">
        <CardTitle icon={<Youtube size={15} />} right={<a href="https://studio.youtube.com" target="_blank" className="chip rounded-full px-3 py-1 text-[11.5px] hover:bg-white/15">YouTube Studio ↗</a>}>Latest videos</CardTitle>
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {yt.list.slice(0, 4).map((v) => (
            <a key={v.id} href={v.id.startsWith('demo') ? undefined : `https://youtube.com/watch?v=${v.id}`} target="_blank" className="group">
              <Thumb v={v} className="aspect-video rounded-2xl ring-1 ring-white/10 transition group-hover:ring-white/30" />
              <div className="mt-2 line-clamp-2 text-[13px] font-semibold">{v.title}</div>
              <div className="mt-1 flex gap-3 text-[11.5px] text-white/50"><span className="flex items-center gap-1"><Eye size={11} />{compact(v.views)}</span><span className="flex items-center gap-1"><Heart size={11} />{compact(v.likes)}</span><span>{v.published}</span></div>
            </a>
          ))}
        </div>
      </Glass>
    </div>
  )
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <div className="glass rounded-2xl border-amber-200/20 px-5 py-3.5 text-[13px] text-amber-100/90">{children}</div>
}
