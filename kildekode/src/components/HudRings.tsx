import { useEffect, useRef } from 'react'
import { jarvisBus } from '../lib/jarvisBus'

/**
 * Iron-Man style HUD around the sphere: tick ring, segmented arcs, a ring of text and corner
 * brackets. Each ring turns at its own speed, faster while JARVIS is listening or thinking.
 * Sized to match the sphere (the sphere's radius is 30% of the shorter side).
 */
export function HudRings({ className = '' }: { className?: string }) {
  const g = useRef<(SVGGElement | null)[]>([])
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const speeds = [4, -7, 2.5, -12, 18]
    const ang = [0, 40, 0, 120, 0]
    let raf = 0, last = performance.now(), boost = 0
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * (reduce ? 0.3 : 1); last = now
      const ph = jarvisBus.get().phase
      const want = ph === 'thinking' ? 4 : ph === 'listening' ? 2.5 : ph === 'answering' || ph === 'speaking' ? 1.8 : 1
      boost += (want - boost) * Math.min(1, dt * 2)
      g.current.forEach((el, i) => { if (!el) return; ang[i] = (ang[i] + speeds[i] * boost * dt) % 360; el.setAttribute('transform', `rotate(${ang[i].toFixed(2)})`) })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick) } }
    document.addEventListener('visibilitychange', vis)
    return () => { cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis) }
  }, [])

  const ticks = Array.from({ length: 120 }, (_, i) => {
    const a = (i / 120) * Math.PI * 2, long = i % 10 === 0, r0 = long ? 83.5 : 85
    return <line key={i} x1={Math.cos(a) * r0} y1={Math.sin(a) * r0} x2={Math.cos(a) * 87} y2={Math.sin(a) * 87} strokeWidth={long ? 0.45 : 0.22} />
  })
  const arc = (r: number, a0: number, a1: number) => {
    const p = (a: number) => `${(Math.cos((a * Math.PI) / 180) * r).toFixed(2)} ${(Math.sin((a * Math.PI) / 180) * r).toFixed(2)}`
    return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`
  }
  const text = 'J.A.R.V.I.S  ·  JUST A RATHER VERY INTELLIGENT SYSTEM  ·  ONLINE  ·  '

  return (
    <svg viewBox="-100 -100 200 200" preserveAspectRatio="xMidYMid meet" className={`pointer-events-none ${className}`} aria-hidden>
      <defs>
        <path id="hud-text-ring" d="M 0 -95.5 A 95.5 95.5 0 1 1 -0.01 -95.5" />
        <radialGradient id="hud-fade" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse">
          <stop offset="0.75" stopColor="#ffb45a" stopOpacity="0.9" /><stop offset="1" stopColor="#ffb45a" stopOpacity="0.25" />
        </radialGradient>
      </defs>
      <g stroke="url(#hud-fade)" fill="none" opacity="0.75">
        {/* fine tick ring */}
        <g ref={(e) => { g.current[0] = e }} stroke="#ffc27a" opacity="0.55">{ticks}</g>
        {/* segmented arcs */}
        <g ref={(e) => { g.current[1] = e }} strokeWidth="1.1" strokeLinecap="round">
          <path d={arc(90.5, 0, 52)} stroke="#ffb45a" opacity="0.8" />
          <path d={arc(90.5, 60, 72)} stroke="#ffb45a" opacity="0.5" />
          <path d={arc(90.5, 150, 230)} stroke="#ff9a3c" opacity="0.7" />
          <path d={arc(90.5, 240, 246)} stroke="#ffb45a" opacity="0.5" />
          <path d={arc(90.5, 300, 340)} stroke="#ffd29a" opacity="0.6" />
        </g>
        {/* text ring */}
        <g ref={(e) => { g.current[2] = e }}>
          <text fill="#ffc98a" stroke="none" fontSize="3.1" letterSpacing="1.1" opacity="0.6" fontFamily="ui-monospace, Consolas, monospace">
            <textPath href="#hud-text-ring">{text + text}</textPath>
          </text>
        </g>
        {/* inner dashed orbit */}
        <g ref={(e) => { g.current[3] = e }}>
          <circle r="79" strokeWidth="0.35" strokeDasharray="1 3" stroke="#ffb45a" opacity="0.6" />
          <path d={arc(79, 200, 260)} strokeWidth="0.9" stroke="#ffd29a" opacity="0.7" />
        </g>
        {/* little scanner blip */}
        <g ref={(e) => { g.current[4] = e }}>
          <circle cx="0" cy="-99" r="0.9" fill="#ffe2b8" stroke="none" />
          <path d={arc(99, -100, -80)} strokeWidth="0.4" stroke="#ffe2b8" opacity="0.5" />
        </g>
      </g>
    </svg>
  )
}
