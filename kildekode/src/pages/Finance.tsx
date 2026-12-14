import { ArrowDownLeft, ArrowUpRight, Landmark, PiggyBank, Wallet } from 'lucide-react'
import { useDash } from '../lib/data'
import { kr } from '../lib/format'
import { CardTitle, DemoTag, Glass } from '../components/Glass'
import { StatCard } from '../components/StatCard'
import { AreaChart } from '../components/Sparkline'

export function Finance() {
  const { finance: f } = useDash()
  const series = f.history.map((h) => h.v)
  const ch = ((series[series.length - 1] - series[0]) / series[0]) * 100
  return (
    <div className="space-y-5">
      <div className="glass flex items-center gap-3 rounded-2xl px-5 py-3.5 text-[13px] text-white/75">
        <Landmark size={16} className="text-rose-300" /> Bank account not connected yet. These are example numbers so you can see the layout. <DemoTag show />
      </div>
      <div className="grid grid-cols-2 gap-5 xl:grid-cols-4">
        <StatCard accent delay={0.05} title="Balance" icon={<Wallet size={17} />} value={f.balance} format={kr} change={ch} sub="Checking account" series={series} />
        <StatCard delay={0.1} title="Money in" icon={<ArrowDownLeft size={17} />} value={f.income} format={kr} change={8.2} sub="This month" />
        <StatCard delay={0.15} title="Money out" icon={<ArrowUpRight size={17} />} value={f.spent} format={kr} change={-4.6} sub="This month" />
        <StatCard delay={0.2} title="Savings" icon={<PiggyBank size={17} />} value={f.savings} format={kr} change={2.1} sub="Savings account" series={[10, 10.4, 10.9, 11.1, 11.5, 11.8, 12]} />
      </div>
      <div className="grid grid-cols-12 gap-5">
        <Glass hover={false} delay={0.25} className="col-span-12 p-6 xl:col-span-7">
          <CardTitle>Balance · 30 days</CardTitle>
          <AreaChart fromZero={false} data={series} labels={f.history.map((h) => h.day.slice(8, 10) + '.' + h.day.slice(5, 7))} />
        </Glass>
        <Glass hover={false} delay={0.3} className="col-span-12 p-6 xl:col-span-5">
          <CardTitle>Recent transactions</CardTitle>
          <div className="space-y-1">
            {f.txns.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-white/[0.05]">
                <div className={`grid h-9 w-9 place-items-center rounded-full ${t.amount > 0 ? 'bg-emerald-400/15 text-emerald-300' : 'chip text-white/70'}`}>{t.amount > 0 ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}</div>
                <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{t.name}</div><div className="text-[11px] text-white/45">{t.category} · {new Date(t.day + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</div></div>
                <div className={`num text-[13.5px] font-semibold ${t.amount > 0 ? 'text-emerald-400' : ''}`}>{t.amount > 0 ? '+' : ''}{kr(t.amount)}</div>
              </div>
            ))}
          </div>
        </Glass>
      </div>
      <p className="px-1 text-[11.5px] text-white/40">When we connect the bank later it must go through the bank's own approval. The app will never ask for your bank password or BankID.</p>
    </div>
  )
}
