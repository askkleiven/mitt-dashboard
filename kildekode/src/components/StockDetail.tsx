import { AnimatePresence, motion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, BarChart3, CandlestickChart, LineChart, Sparkles, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useDash, type Stock } from '../lib/data'
import { useUI } from '../lib/ui'
import { compact, fmt } from '../lib/format'
import { CandleChart, type Candle } from './CandleChart'
import { DemoTag } from './Glass'

const RANGES = [['1d', '1D'], ['5d', '5D'], ['1mo', '1M'], ['6mo', '6M'], ['1y', '1Y'], ['5y', '5Y']] as const

type Detail = {
  symbol: string; name: string; currency: string; exchange: string; price: number; prev: number
  dayHigh?: number; dayLow?: number; yearHigh?: number; yearLow?: number; volume?: number; candles: Candle[]; demo: boolean
}

function mockDetail(s: Stock | undefined, symbol: string, range: string): Detail {
  const n = { '1d': 78, '5d': 65, '1mo': 22, '6mo': 126, '1y': 252, '5y': 260 }[range] ?? 22
  const step = { '1d': 300, '5d': 1800, '1mo': 86400, '6mo': 86400, '1y': 86400, '5y': 604800 }[range] ?? 86400
  const end = s?.price ?? 100
  let seed = [...symbol + range].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 2147483647
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const vol = range === '1d' ? 0.003 : range === '5y' ? 0.04 : 0.018
  const closes = [end]
  for (let i = 1; i < n; i++) closes.unshift(closes[0] / (1 + (r() - 0.48) * vol * 2))
  const now = Math.floor(Date.now() / 1000)
  const candles = closes.map((c, i) => {
    const o = i ? closes[i - 1] * (1 + (r() - 0.5) * vol * 0.4) : c * (1 - vol / 2)
    return { t: now - (n - i) * step, o, c, h: Math.max(o, c) * (1 + r() * vol * 0.6), l: Math.min(o, c) * (1 - r() * vol * 0.6), v: Math.round(2e7 + r() * 6e7) }
  })
  return { symbol, name: s?.name ?? symbol, currency: s?.currency ?? 'USD', exchange: 'Demo', price: end, prev: s ? end - s.change : closes[0], candles, demo: true,
    dayHigh: Math.max(...candles.slice(-5).map((c) => c.h)), dayLow: Math.min(...candles.slice(-5).map((c) => c.l)), yearHigh: end * 1.32, yearLow: end * 0.71, volume: candles[candles.length - 1].v }
}

export function StockDetail() {
  const { stock, openStock, openJarvis } = useUI()
  const d = useDash()
  const base = d.stocks.list.find((s) => s.symbol === stock)
  const [range, setRange] = useState<string>('1mo')
  const [mode, setMode] = useState<'candles' | 'line'>('candles')
  const [data, setData] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => { if (stock) setRange('1mo') }, [stock])
  useEffect(() => {
    if (!stock) return
    let dead = false
    setLoading(true)
    const fallback = () => mockDetail(base, stock, range)
    ;(async () => {
      try {
        if (!d.stocks.live) throw new Error('demo')
        const r = await fetch(`/api/stock?symbol=${encodeURIComponent(stock)}&range=${range}`)
        if (!r.ok) throw new Error()
        const j = await r.json()
        if (!dead) setData({ symbol: j.symbol, name: j.navn, currency: j.valuta, exchange: j.bors, price: j.pris, prev: j.forrige, dayHigh: j.dagHoy, dayLow: j.dagLav, yearHigh: j.aarHoy, yearLow: j.aarLav, volume: j.volum, candles: j.candles, demo: false })
      } catch { if (!dead) setData(fallback()) }
      finally { if (!dead) setLoading(false) }
    })()
    return () => { dead = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stock, range, d.stocks.live])

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && openStock(null)
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [openStock])

  const stats = useMemo(() => {
    if (!data?.candles.length) return null
    const c = data.candles, first = c[0].o, last = c[c.length - 1].c
    const rets = c.slice(1).map((x, i) => Math.log(x.c / c[i].c))
    const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1)
    const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length || 1))
    const perYear = { '1d': 252 * 78, '5d': 252 * 13, '1mo': 252, '6mo': 252, '1y': 252, '5y': 52 }[range] ?? 252
    return {
      periodChange: ((last - first) / first) * 100, periodHigh: Math.max(...c.map((x) => x.h)), periodLow: Math.min(...c.map((x) => x.l)),
      avgVol: c.reduce((a, x) => a + x.v, 0) / c.length, volatility: sd * Math.sqrt(perYear) * 100,
      upDays: Math.round((c.filter((x) => x.c >= x.o).length / c.length) * 100),
    }
  }, [data, range])

  // "Today" numbers come from the live quote list (1-day data); the chart's own previous close belongs to the selected period.
  const price = base?.price ?? data?.price ?? 0
  const chg = base ? base.change : data ? price - data.prev : 0
  const chgPct = base ? base.changePct : data && data.prev ? (chg / data.prev) * 100 : 0
  const prevClose = base ? base.price - base.change : data?.prev
  const up = chgPct >= 0
  const pos52 = data?.yearHigh && data?.yearLow ? Math.min(100, Math.max(0, ((price - data.yearLow) / (data.yearHigh - data.yearLow)) * 100)) : null
  const dp = price >= 1000 ? 0 : 2

  return (
    <AnimatePresence>
      {stock && (
        <motion.div className="fixed inset-0 z-50 grid place-items-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="absolute inset-0 bg-black/55 backdrop-blur-md" onClick={() => openStock(null)} />
          <motion.div initial={{ opacity: 0, y: 30, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 20, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            className="glass glass-strong relative max-h-[92vh] !bg-[#120f18]/85 w-full max-w-[1180px] overflow-y-auto scroll-area p-7">
            {/* header */}
            <div className="flex flex-wrap items-start gap-4">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-rose-400 to-rose-600 text-[13px] font-extrabold shadow-[0_10px_30px_-8px_rgba(244,63,94,.7)]">{stock.replace(/[\^=]/g, '').slice(0, 4)}</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><h2 className="text-[22px] font-semibold tracking-tight">{data?.name ?? base?.name ?? stock}</h2><DemoTag show={!!data?.demo} /></div>
                <div className="text-[12.5px] text-white/50">{stock}{data?.exchange ? ' · ' + data.exchange : ''} · {data?.currency ?? base?.currency}</div>
              </div>
              <div className="ml-auto text-right">
                <div className="num text-[34px] font-extrabold leading-none tracking-tight">{fmt(price, dp)}</div>
                <div className={`mt-1 inline-flex items-center gap-1 text-[13px] font-semibold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {up ? <ArrowUpRight size={15} /> : <ArrowDownRight size={15} />}{chg >= 0 ? '+' : ''}{fmt(chg, 2)} ({chgPct >= 0 ? '+' : ''}{fmt(chgPct, 2)}%) today
                </div>
              </div>
              <button onClick={() => openStock(null)} className="chip grid h-9 w-9 place-items-center rounded-full hover:bg-white/15"><X size={16} /></button>
            </div>

            {/* toolbar */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <div className="chip relative flex rounded-full p-1">
                {RANGES.map(([k, l]) => (
                  <button key={k} onClick={() => setRange(k)} className="relative rounded-full px-3.5 py-1.5 text-[12px] font-semibold">
                    {range === k && <motion.span layoutId="range-pill" className="absolute inset-0 rounded-full bg-white/15 ring-1 ring-white/20" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
                    <span className={`relative ${range === k ? 'text-white' : 'text-white/55'}`}>{l}</span>
                  </button>
                ))}
              </div>
              <div className="chip flex rounded-full p-1">
                {([['candles', <CandlestickChart key="c" size={14} />], ['line', <LineChart key="l" size={14} />]] as const).map(([m, ic]) => (
                  <button key={m} onClick={() => setMode(m)} className={`grid h-7 w-9 place-items-center rounded-full ${mode === m ? 'bg-white/15 text-white' : 'text-white/50'}`}>{ic}</button>
                ))}
              </div>
              <span className="flex items-center gap-1.5 text-[11.5px] text-white/45"><span className="h-0.5 w-4 rounded bg-amber-300/80" /> MA 20</span>
              {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/20 border-t-rose-400" />}
              <button onClick={() => { openStock(null); openJarvis(`In two or three sentences, what's going on with ${data?.name ?? stock} (${stock}). Price ${fmt(price, 2)} ${data?.currency ?? ''}, ${chgPct >= 0 ? '+' : ''}${fmt(chgPct, 2)}% today, ${stats ? fmt(stats.periodChange, 1) + '% over the selected ' + range + ' period' : ''}.`) }}
                className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-violet-400/90 to-rose-500/90 px-4 py-2 text-[12.5px] font-semibold shadow-[0_8px_24px_-8px_rgba(167,139,250,.7)] hover:brightness-110">
                <Sparkles size={14} /> Ask JARVIS
              </button>
            </div>

            {/* chart */}
            <div className="chip mt-4 rounded-3xl p-4">
              {data ? <CandleChart candles={data.candles} mode={mode} range={range} currency={data.currency} /> : <div className="shimmer h-[340px] rounded-2xl" />}
            </div>

            {/* stats */}
            <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Previous close', prevClose != null ? fmt(prevClose, dp) : '–'],
                ['Day range', data?.dayLow != null ? `${fmt(data.dayLow, dp)} – ${fmt(data.dayHigh, dp)}` : '–'],
                ['Volume', data?.volume != null ? compact(data.volume) : '–'],
                ['Avg. volume (period)', stats ? compact(stats.avgVol) : '–'],
                ['Period change', stats ? `${stats.periodChange >= 0 ? '+' : ''}${fmt(stats.periodChange, 2)}%` : '–'],
                ['Period high / low', stats ? `${fmt(stats.periodHigh, dp)} / ${fmt(stats.periodLow, dp)}` : '–'],
                ['Volatility (annualized)', stats ? fmt(stats.volatility, 1) + '%' : '–'],
                ['Green candles', stats ? stats.upDays + '%' : '–'],
              ].map(([k, v], i) => (
                <motion.div key={k} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }} className="chip rounded-2xl px-4 py-3">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-white/45">{k}</div>
                  <div className={`num mt-1 text-[17px] font-bold ${k === 'Period change' && stats ? (stats.periodChange >= 0 ? 'text-emerald-400' : 'text-rose-400') : ''}`}>{v}</div>
                </motion.div>
              ))}
            </div>
            {pos52 != null && (
              <div className="chip mt-3 rounded-2xl px-4 py-3.5">
                <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-white/45"><BarChart3 size={13} />52-week range</div>
                <div className="mt-3 flex items-center gap-3 text-[12.5px]">
                  <span className="num text-white/60">{fmt(data!.yearLow, dp)}</span>
                  <div className="relative h-2 flex-1 rounded-full bg-gradient-to-r from-rose-400/40 via-amber-300/40 to-emerald-400/40">
                    <motion.div initial={{ left: '0%' }} animate={{ left: `${pos52}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,.8)]" />
                  </div>
                  <span className="num text-white/60">{fmt(data!.yearHigh, dp)}</span>
                </div>
              </div>
            )}
            <p className="mt-4 text-[11px] text-white/35">{data?.demo ? 'Demo candles (no live connection).' : 'Source: Yahoo Finance, may be delayed 15–20 min.'} For information only, not investment advice.</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
