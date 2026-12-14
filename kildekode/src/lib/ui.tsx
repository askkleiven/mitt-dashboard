import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type UI = {
  stock: string | null; openStock: (s: string | null) => void
  jarvisOpen: boolean; jarvisAsk: { text: string; n: number } | null
  openJarvis: (question?: string) => void; closeJarvis: () => void
}
const Ctx = createContext<UI | null>(null)

export function UIProvider({ children }: { children: ReactNode }) {
  const [stock, openStock] = useState<string | null>(null)
  const [jarvisOpen, setOpen] = useState(false)
  const [jarvisAsk, setAsk] = useState<{ text: string; n: number } | null>(null)
  const openJarvis = useCallback((q?: string) => { if (q) setAsk({ text: q, n: Date.now() }); setOpen(true) }, [])
  const closeJarvis = useCallback(() => setOpen(false), [])
  return <Ctx.Provider value={{ stock, openStock, jarvisOpen, jarvisAsk, openJarvis, closeJarvis }}>{children}</Ctx.Provider>
}
export function useUI() {
  const u = useContext(Ctx)
  if (!u) throw new Error('UIProvider missing')
  return u
}
