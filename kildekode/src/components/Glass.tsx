import { motion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'

type Props = HTMLMotionProps<'div'> & { children?: ReactNode; hover?: boolean; accent?: boolean; strong?: boolean; delay?: number }

export function Glass({ children, hover = true, accent, strong, className = '', delay = 0, ...rest }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={hover ? { y: -4, scale: 1.01, transition: { type: 'spring', stiffness: 320, damping: 22 } } : undefined}
      className={`glass ${accent ? 'glass-accent' : ''} ${strong ? 'glass-strong' : ''} ${className}`}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'up' | 'down' | 'neutral' | 'accent' | 'white' }) {
  const t = {
    up: 'bg-emerald-400/15 text-emerald-300 ring-emerald-300/20',
    down: 'bg-rose-400/15 text-rose-300 ring-rose-300/20',
    neutral: 'bg-white/8 text-white/70 ring-white/10',
    accent: 'bg-rose-400/20 text-rose-200 ring-rose-300/25',
    white: 'bg-white text-rose-600 ring-white',
  }[tone]
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${t}`}>{children}</span>
}

export function DemoTag({ show, label = 'Demo data' }: { show: boolean; label?: string }) {
  if (!show) return null
  return <span title="Showing example data until this is connected" className="rounded-full bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200/80 ring-1 ring-amber-200/20">{label}</span>
}

export function CardTitle({ icon, children, right }: { icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-2.5">
      {icon && <span className="grid h-8 w-8 place-items-center rounded-full chip text-white/80">{icon}</span>}
      <h3 className="text-[15px] font-semibold tracking-tight">{children}</h3>
      <div className="ml-auto flex items-center gap-2">{right}</div>
    </div>
  )
}
