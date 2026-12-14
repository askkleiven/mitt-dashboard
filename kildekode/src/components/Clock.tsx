import { useEffect, useRef, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { marketOpen, tzParts } from '../lib/format'

/** Smooth analog clock: hands are updated every animation frame. */
export function AnalogClock({ tz, size = 220 }: { tz: string; size?: number }) {
  const h = useRef<SVGGElement>(null), m = useRef<SVGGElement>(null), s = useRef<SVGGElement>(null)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      const now = new Date(), p = tzParts(tz, now)
      const sec = p.s + now.getMilliseconds() / 1000, min = p.m + sec / 60, hr = (p.h % 12) + min / 60
      s.current?.setAttribute('transform', `rotate(${sec * 6} 100 100)`)
      m.current?.setAttribute('transform', `rotate(${min * 6} 100 100)`)
      h.current?.setAttribute('transform', `rotate(${hr * 30} 100 100)`)
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [tz])
  const ticks = Array.from({ length: 60 }, (_, i) => {
    const big = i % 5 === 0, a = (i * 6 * Math.PI) / 180, r1 = big ? 76 : 81, r2 = 86
    return <line key={i} x1={100 + r1 * Math.sin(a)} y1={100 - r1 * Math.cos(a)} x2={100 + r2 * Math.sin(a)} y2={100 - r2 * Math.cos(a)}
      stroke={big ? 'rgba(255,255,255,.85)' : 'rgba(255,255,255,.22)'} strokeWidth={big ? 2.2 : 1} strokeLinecap="round" />
  })
  return (
    <svg viewBox="0 0 200 200" width={size} height={size} className="drop-shadow-[0_20px_40px_rgba(0,0,0,.45)]">
      <defs>
        <radialGradient id={`face-${tz}`} cx="35%" cy="28%" r="80%">
          <stop offset="0" stopColor="rgba(255,255,255,.18)" /><stop offset=".6" stopColor="rgba(255,255,255,.05)" /><stop offset="1" stopColor="rgba(255,255,255,.02)" />
        </radialGradient>
        <linearGradient id={`rim-${tz}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="rgba(255,255,255,.55)" /><stop offset=".5" stopColor="rgba(255,255,255,.06)" /><stop offset="1" stopColor="rgba(251,113,133,.5)" /></linearGradient>
        <filter id={`glow-${tz}`}><feGaussianBlur stdDeviation="1.6" /></filter>
      </defs>
      <circle cx="100" cy="100" r="97" fill={`url(#face-${tz})`} stroke={`url(#rim-${tz})`} strokeWidth="1.5" />
      <circle cx="100" cy="100" r="66" fill="none" stroke="rgba(255,255,255,.05)" />
      {ticks}
      {[12, 3, 6, 9].map((n, i) => (
        <text key={n} x={100 + 62 * Math.sin((i * Math.PI) / 2)} y={100 - 62 * Math.cos((i * Math.PI) / 2) + 5} textAnchor="middle" fontSize="13" fontWeight="600" fill="rgba(255,255,255,.55)">{n}</text>
      ))}
      <g ref={h}><line x1="100" y1="108" x2="100" y2="54" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" /></g>
      <g ref={m}><line x1="100" y1="110" x2="100" y2="30" stroke="rgba(255,255,255,.9)" strokeWidth="3.2" strokeLinecap="round" /></g>
      <g ref={s}>
        <line x1="100" y1="122" x2="100" y2="22" stroke="#fb7185" strokeWidth="3" strokeLinecap="round" filter={`url(#glow-${tz})`} opacity=".7" />
        <line x1="100" y1="122" x2="100" y2="22" stroke="#fb7185" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="100" cy="122" r="3" fill="#fb7185" />
      </g>
      <circle cx="100" cy="100" r="5" fill="#fb7185" /><circle cx="100" cy="100" r="2" fill="#fff" />
    </svg>
  )
}

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t) }, [ms])
  return now
}

export const ZONES = [
  { tz: 'Europe/Oslo', city: 'Oslo', country: 'Norway', flag: '🇳🇴', market: 'Oslo Børs', open: 9 * 60, close: 16 * 60 + 20 },
  { tz: 'America/New_York', city: 'New York', country: 'USA', flag: '🇺🇸', market: 'NYSE', open: 9 * 60 + 30, close: 16 * 60 },
]

export function ZoneRow({ z }: { z: (typeof ZONES)[number] }) {
  const now = useNow(1000)
  const p = tzParts(z.tz, now)
  const day = p.h >= 6 && p.h < 18
  const open = marketOpen(z.tz, z.open, z.close)
  const date = now.toLocaleDateString('en-GB', { timeZone: z.tz, weekday: 'short', day: 'numeric', month: 'short' })
  return (
    <div className="chip flex items-center gap-4 rounded-2xl px-4 py-3">
      <span className="text-2xl">{z.flag}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 text-[14px] font-semibold">{z.city}{day ? <Sun size={13} className="text-amber-300" /> : <Moon size={13} className="text-indigo-300" />}</div>
        <div className="text-[11.5px] text-white/55">{date} · <span className={open ? 'text-emerald-400' : 'text-white/45'}>{z.market} {open ? 'open' : 'closed'}</span></div>
      </div>
      <div className="num text-[28px] font-bold">
        {String(p.h).padStart(2, '0')}:{String(p.m).padStart(2, '0')}<span className="text-[15px] font-medium text-white/40">:{String(p.s).padStart(2, '0')}</span>
      </div>
    </div>
  )
}

export function tzOffsetHours(a: string, b: string) {
  const now = new Date()
  const toMin = (tz: string) => { const p = tzParts(tz, now); return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.m) / 60000 }
  return Math.round((toMin(a) - toMin(b)) / 60)
}
