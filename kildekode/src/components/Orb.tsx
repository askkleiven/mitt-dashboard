import { motion } from 'framer-motion'
import { Sparkles } from 'lucide-react'

export function JarvisOrb({ size = 28, active = false }: { size?: number; active?: boolean }) {
  return (
    <motion.span animate={active ? { rotate: 360 } : { rotate: 0 }} transition={active ? { repeat: Infinity, duration: 3, ease: 'linear' } : {}}
      className="relative inline-block shrink-0 rounded-full" style={{ width: size, height: size, background: 'conic-gradient(from 0deg,#fb7185,#a78bfa,#60a5fa,#f472b6,#fb7185)', boxShadow: '0 0 18px rgba(167,139,250,.55)' }}>
      <span className="absolute inset-[3px] grid place-items-center rounded-full bg-[#14121f]"><Sparkles size={size * 0.45} className="text-rose-200" /></span>
    </motion.span>
  )
}
