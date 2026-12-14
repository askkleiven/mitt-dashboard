import { Play } from 'lucide-react'
import { useState } from 'react'
import type { Video } from '../lib/data'

export function Thumb({ v, className = '' }: { v: Video; className?: string }) {
  const [bad, setBad] = useState(false)
  return (
    <div className={`relative overflow-hidden ${className}`}
      style={{ background: `radial-gradient(120% 90% at 20% 10%, hsl(${v.hue} 90% 65%), hsl(${(v.hue + 40) % 360} 80% 35%) 60%, hsl(${(v.hue + 80) % 360} 70% 18%))` }}>
      {v.thumb && !bad && <img src={v.thumb} onError={() => setBad(true)} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />}
      {(!v.thumb || bad) && <div className="absolute inset-0 grid place-items-center"><Play size={18} className="fill-white/90 text-white/90 drop-shadow" /></div>}
    </div>
  )
}
