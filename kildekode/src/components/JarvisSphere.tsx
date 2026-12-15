import { useEffect, useRef } from 'react'
import { jarvisBus } from '../lib/jarvisBus'

/**
 * The JARVIS "brain". Layers, back to front:
 *  halo → inner counter-rotating shell → nucleus with lens flare → outer web of gold points and threads →
 *  energy filaments racing over the surface → audio ring of bars → sparks → bloom
 *  (cheap: the frame is shrunk and blown up again).
 * It assembles itself on start, breathes when idle, brightens when listening, swirls when thinking
 * and pulses on every spoken word. If the computer is slow it lowers its own quality.
 */
export function JarvisSphere({ className = '', onClick }: { className?: string; onClick?: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const small = Math.min(window.innerWidth, window.innerHeight) < 700
    let hq = true // quality: true = everything on (bloom, all points)

    /* ---------- geometry ---------- */
    const fib = (n: number) => Array.from({ length: n }, (_, i) => {
      const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963229728653
      // start position far away, for the "assemble" intro
      const u = Math.random() * 2 - 1, th = Math.random() * 6.283, rr = 1.25 + Math.random() * 0.9, q = Math.sqrt(1 - u * u)
      return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ph: Math.random() * 6.283, s: 0.55 + Math.random() * 0.95,
        sx: Math.cos(th) * q * rr, sy: u * rr, sz: Math.sin(th) * q * rr, delay: Math.random() * 0.9 }
    })
    const N = small ? 480 : 820, N2 = small ? 120 : 200
    const P = fib(N), Q = fib(N2)
    const neighbours = (pts: typeof P, k: number) => {
      const out: [number, number][] = [], seen = new Set<number>()
      for (let i = 0; i < pts.length; i++) {
        const best: [number, number][] = []
        for (let j = 0; j < pts.length; j++) {
          if (j === i) continue
          const d = pts[i].x * pts[j].x + pts[i].y * pts[j].y + pts[i].z * pts[j].z
          if (best.length < k) { best.push([d, j]); best.sort((a, b) => b[0] - a[0]) }
          else if (d > best[k - 1][0]) { best[k - 1] = [d, j]; best.sort((a, b) => b[0] - a[0]) }
        }
        for (const [, j] of best) { const key = Math.min(i, j) * pts.length + Math.max(i, j); if (!seen.has(key)) { seen.add(key); out.push([i, j]) } }
      }
      return out
    }
    const E = neighbours(P, 3), E2 = neighbours(Q, 2)
    const nLong = Math.floor(N / 7)
    for (let k = 0; k < nLong; k++) E.push([Math.floor(Math.random() * N), Math.floor(Math.random() * N)])
    const longFrom = E.length - nLong

    // energy filaments: bright streaks running along great circles over the surface
    const FIL = Array.from({ length: small ? 6 : 10 }, () => {
      const ax = [Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1]
      const l = Math.hypot(ax[0], ax[1], ax[2]) || 1
      const a = [ax[0] / l, ax[1] / l, ax[2] / l]
      const t0 = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]
      const u = [a[1] * t0[2] - a[2] * t0[1], a[2] * t0[0] - a[0] * t0[2], a[0] * t0[1] - a[1] * t0[0]]
      const lu = Math.hypot(u[0], u[1], u[2]); u[0] /= lu; u[1] /= lu; u[2] /= lu
      const v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]]
      return { u, v, pos: Math.random() * 6.283, sp: (0.5 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1), len: 0.6 + Math.random() * 0.9, r: 1.02 + Math.random() * 0.06 }
    })

    /* ---------- sprites ---------- */
    const sprite = (stops: [number, string][]) => {
      const c = document.createElement('canvas'); c.width = c.height = 64
      const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
      for (const [o, col] of stops) g.addColorStop(o, col)
      x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c
    }
    const SPR = sprite([[0, 'rgba(255,250,235,1)'], [0.16, 'rgba(255,205,120,.95)'], [0.42, 'rgba(255,140,40,.3)'], [1, 'rgba(255,110,20,0)']])
    const SPR_DEEP = sprite([[0, 'rgba(255,190,120,.9)'], [0.3, 'rgba(255,110,40,.35)'], [1, 'rgba(200,60,10,0)']])

    // bloom buffers
    const b1 = document.createElement('canvas'), b2 = document.createElement('canvas')
    const x1 = b1.getContext('2d')!, x2 = b2.getContext('2d')!

    const sparks: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number }[] = []
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now(), t = 0, rotY = 0, energy = 0.25, swirl = 0, lastWord = jarvisBus.lastWord, pulse = 0, listen = 0
    let frames = 0, slowFrames = 0 // slowFrames = -1 once the check is done
    const start = performance.now()
    const kin = new Float32Array(N)
    const proj = new Float32Array(N * 3), proj2 = new Float32Array(N2 * 3)
    const BARS = small ? 72 : 120
    const bars = new Float32Array(BARS)

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, hq ? 1.75 : 1.25)
      const b = cv.getBoundingClientRect(); W = b.width; H = b.height
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
      b1.width = Math.max(1, Math.round(W / 4)); b1.height = Math.max(1, Math.round(H / 4))
      b2.width = Math.max(1, Math.round(W / 12)); b2.height = Math.max(1, Math.round(H / 12))
    }
    const ro = new ResizeObserver(resize); ro.observe(cv); resize()

    const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3))
    const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

    const frame = (now: number) => {
      const rawDt = (now - last) / 1000
      const dt = Math.min(0.05, rawDt) * (reduce ? 0.4 : 1); last = now; t += dt
      // automatic quality: if many of the first ~150 frames are slow, switch to the light version
      const intro = (now - start) / 1000
      // automatic quality: measure the speed between 1.5 s and 4 s after start (after the page has settled);
      // below ~38 frames per second we switch to the light version (no bloom, half the threads and points)
      if (hq && intro > 1.5 && slowFrames >= 0) {
        if (intro < 4) frames++
        else { if (frames / 2.5 < 38) { hq = false; resize() } slowFrames = -1 }
      }

      const phase = jarvisBus.get().phase
      const target = { idle: 0.3, done: 0.32, error: 0.16, listening: 0.7, thinking: 0.58, answering: 0.62, speaking: 0.58 }[phase]
      energy += (target - energy) * Math.min(1, dt * 3)
      swirl += ((phase === 'thinking' ? 1 : phase === 'answering' ? 0.5 : 0) - swirl) * Math.min(1, dt * 2)
      listen += ((phase === 'listening' ? 1 : 0) - listen) * Math.min(1, dt * 4)
      if (jarvisBus.lastWord !== lastWord) {
        lastWord = jarvisBus.lastWord; pulse = Math.min(1.5, pulse + 0.8)
        if (sparks.length < 200) for (let k = 0; k < (hq ? 14 : 6); k++) {
          const p = P[Math.floor(Math.random() * N)], v = 0.25 + Math.random() * 0.55
          sparks.push({ x: p.x, y: p.y, z: p.z, vx: p.x * v, vy: p.y * v, vz: p.z * v, life: 1 })
        }
      }
      if (phase === 'speaking' && Math.random() < dt * 6) pulse = Math.min(1.5, pulse + 0.3)
      if (phase === 'listening' && Math.random() < dt * 3) pulse = Math.min(1.2, pulse + 0.15)
      pulse *= Math.exp(-dt * 4.5)
      rotY += dt * (0.13 + energy * 0.18 + swirl * 1.2)
      const tilt = 0.32 + Math.sin(t * 0.21) * 0.16

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.globalAlpha = 1
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, W, H)
      ctx.globalCompositeOperation = 'lighter'
      const cx = W / 2, cy = H / 2
      const grow = ease(intro / 1.6)
      const R = Math.max(1, Math.min(W, H) * 0.3 * (1 + pulse * 0.035 + Math.sin(t * 1.6) * 0.012 * (1 + energy)) * (0.6 + 0.4 * grow))

      /* halo */
      let g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.1)
      g.addColorStop(0, `rgba(255,140,40,${(0.16 + energy * 0.14 + pulse * 0.08) * grow})`); g.addColorStop(0.45, `rgba(255,95,20,${(0.05 + energy * 0.05) * grow})`); g.addColorStop(1, 'rgba(255,80,10,0)')
      ctx.fillStyle = g; ctx.fillRect(cx - R * 2.2, cy - R * 2.2, R * 4.4, R * 4.4)

      const cY = Math.cos(rotY), sY = Math.sin(rotY), cX = Math.cos(tilt), sX = Math.sin(tilt)
      const rot = (x: number, y: number, z: number, out: Float32Array, o: number, rr: number) => {
        const xa = x * cY + z * sY, za = -x * sY + z * cY
        const yb = y * cX - za * sX, zb = y * sX + za * cX
        const f = 3.2 / (3.2 + zb * Math.min(1, rr / R))
        out[o] = cx + xa * rr * f; out[o + 1] = cy + yb * rr * f; out[o + 2] = zb
      }

      /* inner shell: smaller, turning the other way, deeper red */
      {
        const ci = Math.cos(-rotY * 1.7 + 1), si = Math.sin(-rotY * 1.7 + 1)
        const rr = R * (0.5 + swirl * 0.06 + pulse * 0.04)
        for (let i = 0; i < N2; i++) {
          const p = Q[i], k = ease((intro - 0.4 - p.delay * 0.6) / 1.1)
          const xr = p.x * ci + p.z * si, zr = -p.x * si + p.z * ci
          rot(p.sx + (xr - p.sx) * k, p.sy + (p.y - p.sy) * k, p.sz + (zr - p.sz) * k, proj2, i * 3, rr)
        }
        ctx.beginPath()
        for (const [i, j] of E2) { ctx.moveTo(proj2[i * 3], proj2[i * 3 + 1]); ctx.lineTo(proj2[j * 3], proj2[j * 3 + 1]) }
        ctx.strokeStyle = `rgba(255,110,40,${(0.16 + energy * 0.2) * grow})`; ctx.lineWidth = 0.7; ctx.stroke()
        ctx.globalAlpha = 0.5 * grow
        for (let i = 0; i < N2; i++) {
          const s = 3.5 * Q[i].s
          ctx.drawImage(SPR_DEEP, proj2[i * 3] - s, proj2[i * 3 + 1] - s, s * 2, s * 2)
        }
        ctx.globalAlpha = 1
      }

      /* nucleus */
      const core = (0.5 + energy * 0.35 + pulse * 0.3) * grow
      g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.62)
      g.addColorStop(0, `rgba(255,252,240,${Math.min(1, core)})`); g.addColorStop(0.18, `rgba(255,215,140,${Math.min(1, core * 0.75)})`); g.addColorStop(0.5, `rgba(255,140,40,${Math.min(1, core * 0.3)})`); g.addColorStop(1, 'rgba(255,110,20,0)')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, 6.283); ctx.fill()
      // lens-flare streaks through the nucleus
      for (const [w, h, a] of [[R * 1.9, R * 0.035, 0.5], [R * 0.9, R * 0.02, 0.35]] as const) {
        g = ctx.createRadialGradient(0, 0, 0, 0, 0, w)
        g.addColorStop(0, `rgba(255,235,200,${Math.min(1, a * core)})`); g.addColorStop(1, 'rgba(255,170,90,0)')
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.sin(t * 0.3) * 0.06); ctx.scale(1, h / w)
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w, 0, 6.283); ctx.fill(); ctx.restore()
      }

      /* outer web: move and project the points */
      const wob = 0.05 + energy * 0.09 + pulse * 0.07 + listen * 0.03
      for (let i = 0; i < N; i++) {
        const p = P[i]
        const n = Math.sin(p.x * 3.1 + t * 1.1 + swirl * p.y * 4) * Math.sin(p.y * 2.7 - t * 0.9) + Math.sin(p.z * 3.7 + t * 0.7 + p.ph) * 0.6
        const r = 1 + n * wob + Math.sin(t * 2 + p.ph) * 0.012
        const k = ease((intro - p.delay) / 1.3); kin[i] = k
        rot(p.sx + (p.x * r - p.sx) * k, p.sy + (p.y * r - p.sy) * k, p.sz + (p.z * r - p.sz) * k, proj, i * 3, R)
      }
      // threads in 3 depth bands: far ones dim and red, near ones bright gold
      const bands: [number, number, number, string, number][] = [[-99, -0.3, 0.06, '255,110,40', 0.6], [-0.3, 0.35, 0.12, '255,160,70', 0.65], [0.35, 99, 0.22, '255,205,130', 0.9]]
      const step = hq ? 1 : 2
      for (const [lo, hi, a, col, lw] of bands) {
        ctx.beginPath()
        for (let k = 0; k < E.length; k += k >= longFrom ? 1 : step) {
          const [i, j] = E[k]
          const z = -(proj[i * 3 + 2] + proj[j * 3 + 2]) / 2
          if (z < lo || z >= hi) continue
          if (k >= longFrom && (intro < 2 || (k + Math.floor(t * 0.7)) % 3)) continue
          ctx.moveTo(proj[i * 3], proj[i * 3 + 1]); ctx.lineTo(proj[j * 3], proj[j * 3 + 1])
        }
        ctx.strokeStyle = `rgba(${col},${Math.min(1, a * (0.75 + energy * 0.9 + pulse * 0.4) * grow * grow)})`
        ctx.lineWidth = lw; ctx.stroke()
      }
      // points of light
      for (let i = 0; i < N; i += step) {
        const front = clamp01((-proj[i * 3 + 2] + 1.2) / 2.4)
        const tw = 0.6 + 0.4 * Math.sin(t * 3 + P[i].ph * 5)
        const s = (1.8 + front * 5.5) * P[i].s * (1 + pulse * 0.35) * (small ? 0.85 : 1) * (hq ? 1 : 1.25)
        ctx.globalAlpha = Math.min(1, (0.15 + front * 0.8) * tw * (0.7 + energy * 0.6) * (0.25 + 0.75 * kin[i]))
        ctx.drawImage(SPR, proj[i * 3] - s, proj[i * 3 + 1] - s, s * 2, s * 2)
      }
      ctx.globalAlpha = 1

      /* energy filaments */
      if (intro > 1.2) {
        const fa = Math.min(1, (intro - 1.2) / 0.8)
        ctx.lineCap = 'round'
        for (const f of FIL) {
          f.pos += dt * f.sp * (0.6 + energy * 1.4 + swirl * 2)
          const SEG = hq ? 22 : 12 // fewer pieces per streak on slow PCs
          let px = 0, py = 0
          for (let s = 0; s <= SEG; s++) {
            const a = f.pos - (s / SEG) * f.len * Math.sign(f.sp)
            const ca = Math.cos(a), sa = Math.sin(a)
            const x = (f.u[0] * ca + f.v[0] * sa) * f.r, y = (f.u[1] * ca + f.v[1] * sa) * f.r, z = (f.u[2] * ca + f.v[2] * sa) * f.r
            const xa = x * cY + z * sY, za = -x * sY + z * cY
            const yb = y * cX - za * sX, zb = y * sX + za * cX
            const ff = 3.2 / (3.2 + zb), X = cx + xa * R * ff, Y = cy + yb * R * ff
            const front = clamp01((-zb + 1) / 2)
            if (s > 0) {
              ctx.strokeStyle = `rgba(255,${200 + Math.round(front * 40)},${140 + Math.round(front * 80)},${Math.min(1, (1 - s / SEG) * (0.2 + front * 0.8) * fa * (0.55 + energy * 0.6))})`
              ctx.lineWidth = (1 - s / SEG) * 2.4 + 0.3
              ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(X, Y); ctx.stroke()
            } else {
              const hs = 5 + front * 8
              ctx.globalAlpha = (0.25 + front * 0.75) * fa; ctx.drawImage(SPR, X - hs, Y - hs, hs * 2, hs * 2); ctx.globalAlpha = 1
            }
            px = X; py = Y
          }
        }
      }

      /* audio ring: bars around the sphere */
      {
        const rr = R * 1.2, ga = ease((intro - 0.9) / 1)
        if (ga > 0) {
          ctx.beginPath()
          for (let i = 0; i < BARS; i++) {
            const a = (i / BARS) * 6.283 - Math.PI / 2
            const n = 0.5 + 0.5 * Math.sin(i * 0.9 + t * 7) * Math.sin(i * 0.37 - t * 3.1)
            const want = 0.035 + energy * 0.04 + (pulse * 0.6 + listen * 0.35 + swirl * 0.15) * n * 0.16
            bars[i] += (want - bars[i]) * Math.min(1, dt * 12)
            const l = R * bars[i] * ga
            const ca = Math.cos(a), sa = Math.sin(a)
            ctx.moveTo(cx + ca * rr, cy + sa * rr); ctx.lineTo(cx + ca * (rr + l), cy + sa * (rr + l))
          }
          ctx.lineCap = 'butt'
          ctx.strokeStyle = `rgba(255,190,110,${(0.3 + energy * 0.4) * ga})`; ctx.lineWidth = Math.max(1, ((6.283 * rr) / BARS) * 0.35); ctx.stroke()
        }
      }

      /* sparks */
      for (let k = sparks.length - 1; k >= 0; k--) {
        const s = sparks[k]
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.life -= dt * 0.9
        if (s.life <= 0) { sparks.splice(k, 1); continue }
        const xa = s.x * cY + s.z * sY, za = -s.x * sY + s.z * cY
        const yb = s.y * cX - za * sX, zb = s.y * sX + za * cX
        const f = 3.2 / (3.2 + Math.max(-2.5, zb)), sz = 3 + s.life * 4
        ctx.globalAlpha = s.life * 0.9
        ctx.drawImage(SPR, cx + xa * R * f - sz, cy + yb * R * f - sz, sz * 2, sz * 2)
      }
      ctx.globalAlpha = 1

      /* bloom: shrink the frame twice and lay it back on top, blurred by the scaling */
      if (hq) {
        x1.globalCompositeOperation = 'copy'; x1.drawImage(cv, 0, 0, b1.width, b1.height)
        x2.globalCompositeOperation = 'copy'; x2.drawImage(b1, 0, 0, b2.width, b2.height)
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.imageSmoothingEnabled = true
        ctx.globalAlpha = Math.min(1, 0.4 + energy * 0.25); ctx.drawImage(b1, 0, 0, cv.width, cv.height)
        ctx.globalAlpha = Math.min(1, 0.5 + energy * 0.3 + pulse * 0.2); ctx.drawImage(b2, 0, 0, cv.width, cv.height)
        ctx.globalAlpha = 1
      }
      ctx.globalCompositeOperation = 'source-over'
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame) } }
    document.addEventListener('visibilitychange', vis)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis) }
  }, [])

  return <canvas ref={ref} onClick={onClick} aria-label="JARVIS" className={`block h-full w-full ${onClick ? 'cursor-pointer' : ''} ${className}`} />
}
