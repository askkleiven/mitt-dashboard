import { useEffect, useRef } from 'react'

/** Deep-space background: three layers of twinkling stars, slow drift, a little parallax and the odd shooting star. */
export function Starfield() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext('2d')!
    let W = 0, H = 0, dpr = 1, raf = 0, last = performance.now(), mx = 0, my = 0, px = 0, py = 0
    type Star = { x: number; y: number; r: number; l: number; ph: number; sp: number; warm: boolean }
    let stars: Star[] = []
    const shoot: { x: number; y: number; vx: number; vy: number; life: number }[] = []
    const make = () => {
      const n = Math.round((W * H) / 2600)
      stars = Array.from({ length: n }, () => {
        const l = Math.random() < 0.7 ? 0 : Math.random() < 0.75 ? 1 : 2
        return { x: Math.random() * W, y: Math.random() * H, r: [0.5, 0.9, 1.4][l] * (0.7 + Math.random() * 0.6), l, ph: Math.random() * 6.28, sp: 0.5 + Math.random() * 2, warm: Math.random() < 0.25 }
      })
    }
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = window.innerWidth; H = window.innerHeight
      cv.width = W * dpr; cv.height = H * dpr; make()
    }
    resize(); window.addEventListener('resize', resize)
    const move = (e: PointerEvent) => { mx = (e.clientX / W - 0.5) * 2; my = (e.clientY / H - 0.5) * 2 }
    window.addEventListener('pointermove', move)
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      const t = now / 1000
      px += (mx - px) * dt * 2; py += (my - py) * dt * 2
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
      for (const s of stars) {
        s.x += dt * (2 + s.l * 3); if (s.x > W + 5) s.x = -5
        const ox = -px * (3 + s.l * 7), oy = -py * (3 + s.l * 7)
        const a = (0.35 + s.l * 0.22) * (0.55 + 0.45 * Math.sin(t * s.sp + s.ph))
        ctx.fillStyle = s.warm ? `rgba(255,214,170,${a})` : `rgba(210,225,255,${a})`
        ctx.beginPath(); ctx.arc(s.x + ox, s.y + oy, s.r, 0, 6.283); ctx.fill()
      }
      if (Math.random() < dt * 0.12) { const a = 0.35 + Math.random() * 0.3; shoot.push({ x: Math.random() * W * 0.8, y: Math.random() * H * 0.4, vx: Math.cos(a) * 650, vy: Math.sin(a) * 650, life: 1 }) }
      for (let k = shoot.length - 1; k >= 0; k--) {
        const s = shoot[k]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt * 1.4
        if (s.life <= 0) { shoot.splice(k, 1); continue }
        const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.12, s.y - s.vy * 0.12)
        g.addColorStop(0, `rgba(255,236,210,${s.life})`); g.addColorStop(1, 'rgba(255,236,210,0)')
        ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.12, s.y - s.vy * 0.12); ctx.stroke()
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', move) }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[radial-gradient(80%_70%_at_50%_45%,#1a0f08_0%,#07060c_55%,#020205_100%)]">
      <div className="absolute left-[8%] top-[10%] h-[45vmax] w-[45vmax] rounded-full bg-[#3b1d6e] opacity-[0.16] blur-[120px]" />
      <div className="absolute bottom-[-10%] right-[5%] h-[40vmax] w-[40vmax] rounded-full bg-[#0f3a5c] opacity-[0.18] blur-[120px]" />
      <canvas ref={ref} className="absolute inset-0 h-full w-full" />
    </div>
  )
}
