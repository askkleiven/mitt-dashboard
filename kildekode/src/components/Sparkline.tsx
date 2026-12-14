import { motion } from 'framer-motion'
import { useId, useMemo } from 'react'

function smoothPath(pts: [number, number][]) {
  if (pts.length < 2) return ''
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(2)},${c1[1].toFixed(2)} ${c2[0].toFixed(2)},${c2[1].toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`
  }
  return d
}
function downsample(v: number[], max: number) {
  if (v.length <= max) return v
  const k = v.length / max, o: number[] = []
  for (let i = 0; i < max; i++) { const s = v.slice(Math.floor(i * k), Math.floor((i + 1) * k)); o.push(s.reduce((a, b) => a + b, 0) / s.length) }
  o[max - 1] = v[v.length - 1]
  return o
}

export function Sparkline({ data, color = '#34d399', width = 120, height = 44, fill = true, points = 28, dot = true, strokeWidth = 2 }:
  { data: number[]; color?: string; width?: number; height?: number; fill?: boolean; points?: number; dot?: boolean; strokeWidth?: number }) {
  const id = useId().replace(/:/g, '')
  const { line, area, last } = useMemo(() => {
    const v = downsample(data.filter((x) => Number.isFinite(x)), points)
    if (v.length < 2) return { line: '', area: '', last: null as null | [number, number] }
    const mn = Math.min(...v), mx = Math.max(...v), r = mx - mn || 1, pad = 4
    const pts = v.map((x, i) => [(i / (v.length - 1)) * (width - pad * 2) + pad, height - pad - ((x - mn) / r) * (height - pad * 2)] as [number, number])
    const line = smoothPath(pts)
    return { line, area: `${line} L${pts[pts.length - 1][0]},${height} L${pts[0][0]},${height} Z`, last: pts[pts.length - 1] }
  }, [data, width, height, points])
  if (!line) return <svg width={width} height={height} />
  return (
    <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="overflow-visible" style={{ maxWidth: width }}>
      <defs>
        <linearGradient id={'f' + id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
        <filter id={'g' + id}><feGaussianBlur stdDeviation="2.5" /></filter>
      </defs>
      {fill && <motion.path d={area} fill={`url(#f${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1, delay: 0.3 }} />}
      <path d={line} fill="none" stroke={color} strokeWidth={strokeWidth + 2} opacity={0.35} filter={`url(#g${id})`} />
      <motion.path d={line} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" vectorEffect="non-scaling-stroke"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, ease: 'easeOut' }} />
      {dot && last && <motion.circle cx={last[0]} cy={last[1]} r={3} fill="#fff" stroke={color} strokeWidth={2} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 1.1 }} />}
    </svg>
  )
}

export function AreaChart({ data, labels, color = 'rgb(251 113 133)', height = 220, fromZero = true }: { data: number[]; labels: string[]; color?: string; height?: number; fromZero?: boolean }) {
  const W = 1000, H = height, id = useId().replace(/:/g, '')
  if (data.length < 2) return <div className="grid h-40 place-items-center text-sm text-white/50">No data yet</div>
  const lo = fromZero ? 0 : Math.min(...data) * 0.97, mx = (Math.max(...data) - lo) * 1.1 || 1
  const pts = data.map((v, i) => [(i / (data.length - 1)) * W, H - 24 - ((v - lo) / mx) * (H - 40)] as [number, number])
  const line = smoothPath(pts)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-[220px] w-full">
      <defs><linearGradient id={'a' + id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".4" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {[0.25, 0.5, 0.75].map((f) => <line key={f} x1="0" x2={W} y1={(H - 24) * f} y2={(H - 24) * f} stroke="rgba(255,255,255,.06)" strokeDasharray="4 6" />)}
      <motion.path d={`${line} L${W},${H - 24} L0,${H - 24} Z`} fill={`url(#a${id})`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
      <motion.path d={line} fill="none" stroke={color} strokeWidth={2.5} vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeOut' }} />
      {labels.map((l, i) => (i % 7 === 0 || i === labels.length - 1) && (
        <text key={i} x={pts[i][0]} y={H - 4} fontSize="12" fill="rgba(255,255,255,.45)" textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}>{l}</text>
      ))}
    </svg>
  )
}
