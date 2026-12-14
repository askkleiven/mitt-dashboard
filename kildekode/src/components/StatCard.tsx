import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { Glass } from './Glass'
import { Sparkline } from './Sparkline'
import { AnimatedNumber } from './AnimatedNumber'
import { fmt } from '../lib/format'

type Props = {
  title: string; icon: ReactNode; value: number; format?: (n: number) => string
  change?: number | null; changeLabel?: string; sub?: string; series?: number[]; accent?: boolean; delay?: number; demo?: boolean; onClick?: () => void
}
export function StatCard({ title, icon, value, format = (n) => fmt(n), change, changeLabel, sub, series, accent, delay, demo, onClick }: Props) {
  const up = (change ?? 0) >= 0
  return (
    <Glass accent={accent} delay={delay} onClick={onClick} className={`flex min-h-[176px] flex-col p-5 ${onClick ? 'cursor-pointer' : ''}`}>
      <div className="flex items-start justify-between">
        <span className={`grid h-10 w-10 place-items-center rounded-full ${accent ? 'bg-white/20' : 'chip'} text-white/90`}>{icon}</span>
        {change != null && (
          <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-semibold ${accent ? 'bg-white text-rose-600' : up ? 'bg-emerald-400/15 text-emerald-400' : 'bg-rose-400/15 text-rose-400'}`}>
            {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{fmt(Math.abs(change), 1)}%
          </span>
        )}
      </div>
      <div className="mt-4 text-[28px] font-extrabold sm:text-[34px] leading-none tracking-tight"><AnimatedNumber value={value} format={format} /></div>
      <div className="mt-auto flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:items-end sm:gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-semibold">{title}{demo && <span className="ml-1.5 align-middle text-[9px] font-bold uppercase tracking-wider text-amber-200/70">demo</span>}</div>
          <div className={`truncate text-[11.5px] ${accent ? 'text-white/75' : 'text-white/60'}`}>{sub ?? changeLabel}</div>
        </div>
        {series && series.length > 1 && (
          <div className="w-full shrink-0 sm:w-[110px]"><Sparkline data={series} width={110} height={36} color={accent ? '#ffffff' : up ? '#34d399' : '#fb7185'} /></div>
        )}
      </div>
    </Glass>
  )
}
