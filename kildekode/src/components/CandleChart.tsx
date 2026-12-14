import { motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { compact, fmt } from '../lib/format'

export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number }

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(800)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function CandleChart({ candles, mode, range, currency }: { candles: Candle[]; mode: 'candles' | 'line'; range: string; currency: string }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 340, VH = 70, PADR = 64, PADT = 12
  const chartH = H - VH - 28
  const g = useMemo(() => {
    if (!candles.length) return null
    const lo = Math.min(...candles.map((c) => c.l)), hi = Math.max(...candles.map((c) => c.h))
    const pad = (hi - lo) * 0.08 || hi * 0.01
    const min = lo - pad, max = hi + pad
    const vmax = Math.max(...candles.map((c) => c.v)) || 1
    const plotW = W - PADR
    const step = plotW / candles.length
    const x = (i: number) => i * step + step / 2
    const y = (p: number) => PADT + (1 - (p - min) / (max - min)) * (chartH - PADT)
    const ticks = Array.from({ length: 5 }, (_, i) => min + ((max - min) * (i + 0.5)) / 5)
    const ma: (number | null)[] = candles.map((_, i) => (i < 19 ? null : candles.slice(i - 19, i + 1).reduce((a, c) => a + c.c, 0) / 20))
    return { min, max, vmax, step, x, y, ticks, plotW, ma }
  }, [candles, W, chartH])
  if (!g) return <div ref={ref} className="grid h-[340px] place-items-center text-white/45">No price data for this period.</div>
  const up = candles[candles.length - 1].c >= candles[0].o
  const lineColor = up ? '#34d399' : '#fb7185'
  const bw = Math.max(1.5, Math.min(14, g.step * 0.62))
  const linePath = candles.map((c, i) => `${i ? 'L' : 'M'}${g.x(i).toFixed(1)},${g.y(c.c).toFixed(1)}`).join(' ')
  const maPath = g.ma.map((m, i) => (m == null ? '' : `${g.ma[i - 1] == null ? 'M' : 'L'}${g.x(i).toFixed(1)},${g.y(m).toFixed(1)}`)).join(' ')
  const label = (t: number) => {
    const d = new Date(t * 1000)
    return range === '1d' || range === '5d'
      ? d.toLocaleString('en-GB', { weekday: range === '5d' ? 'short' : undefined, hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: range === '5y' ? '2-digit' : undefined })
  }
  const hc = hover != null ? candles[hover] : null
  const nLabels = Math.max(2, Math.floor(g.plotW / 120))
  return (
    <div ref={ref} className="relative select-none"
      onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientX - r.left) / g.step); setHover(i >= 0 && i < candles.length ? i : null) }}
      onMouseLeave={() => setHover(null)}>
      <svg width={W} height={H} className="block">
        <defs>
          <linearGradient id="lineFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={lineColor} stopOpacity=".28" /><stop offset="1" stopColor={lineColor} stopOpacity="0" /></linearGradient>
        </defs>
        {g.ticks.map((p) => (
          <g key={p}>
            <line x1={0} x2={g.plotW} y1={g.y(p)} y2={g.y(p)} stroke="rgba(255,255,255,.06)" strokeDasharray="3 6" />
            <text x={W - 4} y={g.y(p) + 4} textAnchor="end" fontSize="11" fill="rgba(255,255,255,.45)" className="num">{fmt(p, p >= 1000 ? 0 : 2)}</text>
          </g>
        ))}
        {/* volume */}
        {candles.map((c, i) => (
          <rect key={'v' + i} x={g.x(i) - bw / 2} width={bw} y={H - 28 - (c.v / g.vmax) * VH} height={(c.v / g.vmax) * VH} rx={1}
            fill={c.c >= c.o ? 'rgba(52,211,153,.25)' : 'rgba(251,113,133,.25)'} />
        ))}
        {mode === 'line' ? (
          <>
            <motion.path key={'f' + range} d={`${linePath} L${g.x(candles.length - 1)},${chartH} L${g.x(0)},${chartH} Z`} fill="url(#lineFill)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} />
            <motion.path key={'l' + range} d={linePath} fill="none" stroke={lineColor} strokeWidth={2} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: 'easeOut' }} />
          </>
        ) : (
          candles.map((c, i) => {
            const upC = c.c >= c.o, col = upC ? '#34d399' : '#fb7185'
            const top = g.y(Math.max(c.o, c.c)), bh = Math.max(1, Math.abs(g.y(c.o) - g.y(c.c)))
            return (
              <motion.g key={range + i} initial={{ opacity: 0, scaleY: 0.3 }} animate={{ opacity: hover == null || hover === i ? 1 : 0.55, scaleY: 1 }}
                transition={{ duration: 0.35, delay: Math.min(0.6, i * (0.6 / candles.length)) }} style={{ transformOrigin: `${g.x(i)}px ${g.y(c.c)}px` }}>
                <line x1={g.x(i)} x2={g.x(i)} y1={g.y(c.h)} y2={g.y(c.l)} stroke={col} strokeWidth={1} />
                <rect x={g.x(i) - bw / 2} y={top} width={bw} height={bh} rx={Math.min(2, bw / 4)} fill={upC ? col : col} fillOpacity={upC ? 0.9 : 0.85} />
              </motion.g>
            )
          })
        )}
        {maPath && <path d={maPath} fill="none" stroke="rgba(251,191,36,.75)" strokeWidth={1.4} strokeDasharray="1 0" />}
        {/* x labels */}
        {Array.from({ length: nLabels }, (_, k) => Math.round((k * (candles.length - 1)) / (nLabels - 1))).map((i, k) => (
          <text key={k} x={g.x(i)} y={H - 8} fontSize="11" fill="rgba(255,255,255,.4)" textAnchor={k === 0 ? 'start' : k === nLabels - 1 ? 'end' : 'middle'}>{label(candles[i].t)}</text>
        ))}
        {/* last price */}
        <line x1={0} x2={g.plotW} y1={g.y(candles[candles.length - 1].c)} y2={g.y(candles[candles.length - 1].c)} stroke={lineColor} strokeOpacity=".5" strokeDasharray="2 4" />
        <rect x={g.plotW + 4} y={g.y(candles[candles.length - 1].c) - 10} width={PADR - 6} height={20} rx={6} fill={lineColor} />
        <text x={g.plotW + 4 + (PADR - 6) / 2} y={g.y(candles[candles.length - 1].c) + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#07070d" className="num">{fmt(candles[candles.length - 1].c, candles[0].c >= 1000 ? 0 : 2)}</text>
        {hc && hover != null && (
          <>
            <line x1={g.x(hover)} x2={g.x(hover)} y1={0} y2={H - 28} stroke="rgba(255,255,255,.25)" />
            <line x1={0} x2={g.plotW} y1={g.y(hc.c)} y2={g.y(hc.c)} stroke="rgba(255,255,255,.15)" />
          </>
        )}
      </svg>
      {hc && hover != null && (
        <div className="pointer-events-none absolute top-2 rounded-2xl border border-white/10 bg-black/60 px-3.5 py-2.5 text-[11.5px] backdrop-blur-xl"
          style={{ left: Math.min(Math.max(8, g.x(hover) + 14), W - 200) }}>
          <div className="mb-1 font-semibold text-white/80">{new Date(hc.t * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: range === '1d' || range === '5d' ? '2-digit' : undefined, minute: range === '1d' || range === '5d' ? '2-digit' : undefined })}</div>
          <div className="num grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-white/60">
            <span>Open</span><b className="text-right text-white">{fmt(hc.o, 2)}</b>
            <span>High</span><b className="text-right text-white">{fmt(hc.h, 2)}</b>
            <span>Low</span><b className="text-right text-white">{fmt(hc.l, 2)}</b>
            <span>Close</span><b className={`text-right ${hc.c >= hc.o ? 'text-emerald-400' : 'text-rose-400'}`}>{fmt(hc.c, 2)}</b>
            <span>Volume</span><b className="text-right text-white">{compact(hc.v)}</b>
          </div>
          <div className="mt-1 text-[10px] text-white/40">{currency}</div>
        </div>
      )}
    </div>
  )
}
