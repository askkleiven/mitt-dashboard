import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Tint = 'neutral' | 'blue' | 'purple' | 'emerald' | 'rose'
export type BlurLevel = 'low' | 'medium' | 'high'

export const TINTS: Record<Tint, { label: string; rgb: string; orbs: [string, string, string] }> = {
  neutral: { label: 'Neutral', rgb: '255 255 255', orbs: ['#3b3b55', '#5a3a4a', '#2a3550'] },
  blue: { label: 'Blue', rgb: '147 197 253', orbs: ['#1d4ed8', '#0ea5e9', '#4338ca'] },
  purple: { label: 'Purple', rgb: '196 181 253', orbs: ['#6d28d9', '#a21caf', '#4338ca'] },
  emerald: { label: 'Emerald', rgb: '110 231 183', orbs: ['#047857', '#0d9488', '#155e75'] },
  rose: { label: 'Rose', rgb: '253 164 175', orbs: ['#be123c', '#c2410c', '#7e22ce'] },
}
export const BLURS: Record<BlurLevel, { label: string; px: number }> = {
  low: { label: 'Low', px: 12 },
  medium: { label: 'Medium', px: 24 },
  high: { label: 'High', px: 40 },
}

type Theme = {
  tint: Tint; blur: BlurLevel; name: string
  setTint: (t: Tint) => void; setBlur: (b: BlurLevel) => void; setName: (n: string) => void
}
const Ctx = createContext<Theme | null>(null)

function read<T extends string>(k: string, fallback: T, allowed: readonly string[]): T {
  const v = localStorage.getItem(k)
  return v && allowed.includes(v) ? (v as T) : fallback
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [tint, setTint] = useState<Tint>(() => read('gd.tint', 'rose', Object.keys(TINTS)))
  const [blur, setBlur] = useState<BlurLevel>(() => read('gd.blur', 'medium', Object.keys(BLURS)))
  const [name, setName] = useState<string>(() => localStorage.getItem('gd.name') ?? '')

  useEffect(() => {
    const r = document.documentElement.style
    r.setProperty('--tint', TINTS[tint].rgb)
    r.setProperty('--blur', BLURS[blur].px + 'px')
    localStorage.setItem('gd.tint', tint)
    localStorage.setItem('gd.blur', blur)
  }, [tint, blur])
  useEffect(() => { localStorage.setItem('gd.name', name) }, [name])

  return <Ctx.Provider value={{ tint, blur, name, setTint, setBlur, setName }}>{children}</Ctx.Provider>
}

export function useTheme() {
  const t = useContext(Ctx)
  if (!t) throw new Error('ThemeProvider missing')
  return t
}
