import { useEffect, useRef } from 'react'
import { jarvisBus } from '../lib/jarvisBus'

/**
 * The JARVIS "brain": a slowly turning ball of glowing gold points joined by thin threads.
 * It breathes when idle, brightens when listening, swirls while thinking and pulses on
 * every word he speaks. Drawn on a 2D canvas with additive light, so it runs on any PC/phone.
 */
export function JarvisSphere({ className = '', onClick }: { className?: string; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const small = Math.min(window.innerWidth, window.innerHeight) < 700
    const N = small ? 460 : 760
    // points spread evenly over a sphere (Fibonacci lattice)
    const P = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653
      return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ph: Math.random() * Math.PI * 2, s: 0.6 + Math.random() * 0.9 }
    })
    // each point is joined to its nearest neighbours
    const E: [number, number][] = []
    const seen = new Set<number>()
    for (let i = 0; i < N; i++) {
      const best: [number, number][] = []
      for (let j = 0; j < N; j++) {
        if (j === i) continue
        const d = P[i].x * P[j].x + P[i].y * P[j].y + P[i].z * P[j].z
        if (best.length < 3) { best.push([d, j]); best.sort((a, b) => b[0] - a[0]) }
        else if (d > best[2][0]) { best[2] = [d, j]; best.sort((a, b) => b[0] - a[0]) }
      }
      for (const [, j] of best) { const key = Math.min(i, j) * N + Math.max(i, j); if (!seen.has(key)) { seen.add(key); E.push([i, j]) } }
    }
    // a few extra long threads across the sphere for the "web of light" look
    for (let k = 0; k < N / 6; k++) E.push([Math.floor(Math.random() * N), Math.floor(Math.random() * N)])
    const long = E.length - Math.floor(N / 6)

    // soft round light sprite
    const spr = document.createElement('canvas'); spr.width = spr.height = 64
    const sc = spr.getContext('2d')!
    const g0 = sc.createRadialGradient(32, 32, 0, 32, 32, 32)
    g0.addColorStop(0, 'rgba(255,248,230,1)'); g0.addColorStop(0.18, 'rgba(255,200,110,.9)'); g0.addColorStop(0.45, 'rgba(255,140,40,.28)'); g0.addColorStop(1, 'rgba(255,120,20,0)')
    sc.fillStyle = g0; sc.fillRect(0, 0, 64, 64)

    const sparks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = []
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now(), t = 0, rotY = 0, energy = 0.25, swirl = 0, lastWord = 0, pulse = 0
    const proj = new Float32Array(N * 3)

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      const b = cv.getBoundingClientRect(); W = b.width; H = b.height
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
    }
    const ro = new ResizeObserver(resize); ro.observe(cv); resize()

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt
      const phase = jarvisBus.get().phase
      const target = { idle: 0.28, done: 0.3, error: 0.16, listening: 0.62, thinking: 0.55, answering: 0.6, speaking: 0.55 }[phase]
      energy += (target - energy) * Math.min(1, dt * 3)
      swirl += ((phase === 'thinking' ? 1 : phase === 'answering' ? 0.5 : 0) - swirl) * Math.min(1, dt * 2)
      if (jarvisBus.lastWord !== lastWord) {
        lastWord = jarvisBus.lastWord; pulse = Math.min(1.4, pulse + 0.75)
        for (let k = 0; k < (small ? 6 : 12); k++) {
          const p = P[Math.floor(Math.random() * N)], v = 0.25 + Math.random() * 0.5
          sparks.push({ x: p.x, y: p.y, z: p.z, vx: p.x * v, vy: p.y * v, vz: p.z * v, life: 1 })
        }
      }
      if (phase === 'speaking' && Math.random() < dt * 5) pulse = Math.min(1.4, pulse + 0.25) // keeps him alive between words
      pulse *= Math.exp(-dt * 4.5)
      rotY += dt * (0.14 + energy * 0.2 + swirl * 1.1)
      const tilt = 0.35 + Math.sin(t * 0.21) * 0.18

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'lighter'
      const cx = W / 2, cy = H / 2
      const R = Math.min(W, H) * 0.34 * (1 + pulse * 0.035 + Math.sin(t * 1.6) * 0.012 * (1 + energy))

      // outer halo and hot core
      let g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.9)
      g.addColorStop(0, `rgba(255,140,40,${0.16 + energy * 0.14 + pulse * 0.08})`); g.addColorStop(0.5, `rgba(255,100,20,${0.05 + energy * 0.05})`); g.addColorStop(1, 'rgba(255,90,10,0)')
      ctx.fillStyle = g; ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4)
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75)
      g.addColorStop(0, `rgba(255,250,235,${0.55 + energy * 0.3 + pulse * 0.25})`); g.addColorStop(0.25, `rgba(255,200,110,${0.35 + energy * 0.25})`); g.addColorStop(1, 'rgba(255,130,30,0)')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 0.75, 0, Math.PI * 2); ctx.fill()

      // move and project the points
      const cy0 = Math.cos(rotY), sy0 = Math.sin(rotY), cx0 = Math.cos(tilt), sx0 = Math.sin(tilt)
      const wob = 0.05 + energy * 0.09 + pulse * 0.07
      for (let i = 0; i < N; i++) {
        const p = P[i]
        const n = Math.sin(p.x * 3.1 + t * 1.1 + swirl * p.y * 4) * Math.sin(p.y * 2.7 - t * 0.9) + Math.sin(p.z * 3.7 + t * 0.7 + p.ph) * 0.6
        const r = 1 + n * wob + Math.sin(t * 2 + p.ph) * 0.012
        let x = p.x * r, y = p.y * r, z = p.z * r
        const x1 = x * cy0 + z * sy0, z1 = -x * sy0 + z * cy0
        const y2 = y * cx0 - z1 * sx0, z2 = y * sx0 + z1 * cx0
        x = x1; y = y2; z = z2
        const f = 3.2 / (3.2 + z)
        proj[i * 3] = cx + x * R * f; proj[i * 3 + 1] = cy + y * R * f; proj[i * 3 + 2] = z
      }

      // threads, in 3 depth bands so each band is one stroke
      const bands = [[-1.6, -0.3, 0.05], [-0.3, 0.35, 0.11], [0.35, 1.6, 0.2]]
      for (const [lo, hi, a] of bands) {
        ctx.beginPath()
        for (let k = 0; k < E.length; k++) {
          const [i, j] = E[k]
          const z = -(proj[i * 3 + 2] + proj[j * 3 + 2]) / 2 // nearer = larger
          if (z < lo || z >= hi) continue
          if (k >= long && (k + Math.floor(t * 0.6)) % 3) continue // long threads flicker in and out
          ctx.moveTo(proj[i * 3], proj[i * 3 + 1]); ctx.lineTo(proj[j * 3], proj[j * 3 + 1])
        }
        ctx.strokeStyle = `rgba(255,${150 + Math.round(energy * 60)},60,${a * (0.75 + energy * 0.9 + pulse * 0.4)})`
        ctx.lineWidth = 0.6 + (hi > 1 ? 0.35 : 0)
        ctx.stroke()
      }

      // points of light
      for (let i = 0; i < N; i++) {
        const z = -proj[i * 3 + 2], front = (z + 1.2) / 2.4
        const tw = 0.65 + 0.35 * Math.sin(t * 3 + P[i].ph * 5)
        const s = (2 + front * 5.5) * P[i].s * (1 + pulse * 0.35) * (small ? 0.85 : 1)
        ctx.globalAlpha = Math.min(1, (0.18 + front * 0.75) * tw * (0.7 + energy * 0.6))
        ctx.drawImage(spr, proj[i * 3] - s, proj[i * 3 + 1] - s, s * 2, s * 2)
      }

      // sparks thrown out when he speaks
      for (let k = sparks.length - 1; k >= 0; k--) {
        const s = sparks[k]
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt * 0.9
        if (s.life <= 0) { sparks.splice(k, 1); continue }
        const x1 = s.x * cy0 + s.z * sy0, z1 = -s.x * sy0 + s.z * cy0
        const y2 = s.y * cx0 - z1 * sx0, z2 = s.y * sx0 + z1 * cx0
        const f = 3.2 / (3.2 + z2), sz = 3 + s.life * 4
        ctx.globalAlpha = s.life * 0.9
        ctx.drawImage(spr, cx + x1 * R * f - sz, cy + y2 * R * f - sz, sz * 2, sz * 2)
      }
      ctx.globalAlpha = 1

      // thin orbit rings
      ctx.lineWidth = 1
      for (let k = 0; k < 3; k++) {
        const rr = R * (1.28 + k * 0.16), ang = t * (0.15 + k * 0.07) * (k % 2 ? -1 : 1) + k
        ctx.strokeStyle = `rgba(255,170,80,${0.1 + energy * 0.12})`
        ctx.setLineDash(k === 1 ? [2, 10] : k === 2 ? [40, 18, 4, 18] : [])
        ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * (0.22 + k * 0.08), 0.35 - k * 0.5, ang, ang + Math.PI * (1.2 + k * 0.25)); ctx.stroke()
      }
      ctx.setLineDash([])
      ctx.globalCompositeOperation = 'source-over'
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } }
    document.addEventListener('visibilitychange', vis)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis) }
  }, [])

  return <canvas ref={ref} onClick={onClick} className={`block h-full w-full ${onClick ? 'cursor-pointer' : ''} ${className}`} />
}
