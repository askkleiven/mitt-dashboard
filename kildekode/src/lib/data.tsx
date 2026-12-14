import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { isoDay } from './format'

/* ---------------- types ---------------- */
export type Video = { id: string; title: string; views: number; likes: number; comments: number; published: string; type: string; thumb?: string; hue: number }
export type YouTube = {
  live: boolean; channel: string; subs: number | null; views: number; videos: number
  views28: number; watchHours28: number; avgDuration: number; likes28: number; subsNet28: number
  change: { views: number | null; watch: number | null; avgDuration: number | null; subs: number | null }
  daily: { day: string; views: number; subs: number }[]
  list: Video[]; error?: string
}
export type Stock = { symbol: string; name: string; price: number; change: number; changePct: number; currency: string; series: number[]; error?: string }
export type Mail = { id: string; from: string; address: string; subject: string; snippet: string; ts: number; unread: boolean; url?: string }
export type CalEvent = { id: string; title: string; day: string; time: string; source: 'local' | 'google' | 'demo'; note?: string; location?: string; url?: string }
export type Txn = { id: string; name: string; category: string; amount: number; day: string }
export type ClaudeStatus = { available: boolean; hasKey: boolean; masked: string; model: string; models: { id: string; name: string }[]; importError?: string; persona: string; defaultPersona: boolean; name: string
  brain: 'auto' | 'claude' | 'gemini'; active: 'claude' | 'gemini'; ready: boolean; activeModel: string
  gemini: { hasKey: boolean; masked: string; model: string; models: { id: string; name: string }[] } }
export type Google = { client: boolean; loggedIn: boolean; access: { youtube: boolean; gmail: boolean; calendar: boolean }; dataDir?: string; backend: boolean
  account: string; login: { status: 'idle' | 'venter' | 'ok' | 'mangler' | 'feil'; message: string; url: string } }

export type UpdateInfo = { version: number; latest: number | null; available: boolean; notes: string; error: string | null; status: string; canRestart: boolean }
export type Dash = {
  loading: boolean
  google: Google
  yt: YouTube
  stocks: { live: boolean; list: Stock[]; updated?: number; error?: string }
  mail: { live: boolean; list: Mail[]; unread: number; error?: string }
  events: CalEvent[]
  finance: { balance: number; income: number; spent: number; savings: number; history: { day: string; v: number }[]; txns: Txn[] }
  tickers: string[]
  claude: ClaudeStatus
  update: UpdateInfo
  actions: {
    refresh: () => Promise<void>
    addEvent: (e: { title: string; day: string; time: string; note: string }) => Promise<void>
    deleteEvent: (id: string) => Promise<void>
    login: () => Promise<void>
    logout: () => Promise<void>
    uploadClient: (text: string) => Promise<void>
    saveTickers: (t: string[]) => Promise<void>
    saveClaudeKey: (key: string) => Promise<void>
    setClaudeModel: (model: string) => Promise<void>
    forgetClaudeKey: () => Promise<void>
    saveGeminiKey: (key: string) => Promise<void>
    setGeminiModel: (model: string) => Promise<void>
    forgetGeminiKey: () => Promise<void>
    setBrain: (brain: 'auto' | 'claude' | 'gemini') => Promise<void>
    setPersona: (p: { persona?: string; name?: string; reset?: boolean }) => Promise<void>
  }
}

/* ---------------- mock data (realistic + "alive") ---------------- */
const rnd = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
function walk(start: number, n: number, vol: number, seed: number, drift = 0) {
  const r = rnd(seed); const out = [start]
  for (let i = 1; i < n; i++) out.push(out[i - 1] * (1 + (r() - 0.5) * vol + drift))
  return out
}
const MOCK_STOCKS: [string, string, number, number][] = [
  ['AAPL', 'Apple', 281.4, 11], ['TSLA', 'Tesla', 431.9, 23], ['NVDA', 'NVIDIA', 176.5, 31],
  ['MSFT', 'Microsoft', 512.3, 41], ['GOOGL', 'Alphabet', 248.7, 53], ['EQNR.OL', 'Equinor', 249.4, 67],
]
function mockStocks(): Stock[] {
  return MOCK_STOCKS.map(([symbol, name, p, seed]) => {
    const series = walk(p * 0.99, 60, 0.006, seed, 0.0002)
    const prev = series[0]
    const price = series[series.length - 1]
    return { symbol, name, price, change: price - prev, changePct: ((price - prev) / prev) * 100, currency: symbol.endsWith('.OL') ? 'NOK' : 'USD', series }
  })
}
const TITLES = ['Only 1% can name the largest planet 🪐', 'Mix blue + yellow = ? 🎨', 'Lightning never strikes twice? ⚡', '50 questions only geniuses pass', 'Guess the capital in 3 seconds', 'Fastest animal on Earth?']
function mockYouTube(): YouTube {
  const today = new Date()
  const daily = Array.from({ length: 28 }, (_, i) => {
    const d = new Date(today); d.setDate(d.getDate() - 27 + i)
    return { day: isoDay(d), views: Math.round(700 + 520 * Math.sin(i / 3.6) + i * 46 + (i % 5) * 60), subs: 4 + (i % 6) + Math.round(i / 4) }
  })
  const list = TITLES.map((t, i) => {
    const d = new Date(today); d.setDate(d.getDate() - i * 2)
    return { id: 'demo' + i, title: t, views: Math.round(18400 / (i + 1.2)), likes: Math.round(820 / (i + 1)), comments: 40 - i * 5, published: isoDay(d), type: i === 3 ? 'Long' : 'Short', hue: (i * 57 + 340) % 360 }
  })
  return {
    live: false, channel: "Bet You Can't", subs: 1284, views: 248_210, videos: 42,
    views28: daily.reduce((a, b) => a + b.views, 0), watchHours28: 412, avgDuration: 38, likes28: 3920, subsNet28: 318,
    change: { views: 24.6, watch: 18.2, avgDuration: -3.1, subs: 12.4 }, daily, list,
  }
}
function mockMail(): Mail[] {
  const now = Date.now() / 1000
  const m: [string, string, string][] = [
    ['YouTube', 'Your Short just passed 10K views 🎉', 'Congrats! “Only 1% can name the largest planet” is taking off…'],
    ['Mamma', 'Middag kl 17?', 'Hei! Lager taco i dag, kommer du hjem til middag?'],
    ['Google Cloud', 'Welcome to Google Cloud', 'Your project “BetYouCant Stats” is ready. Here are a few next steps…'],
    ['Kahoot!', 'Trending quiz topics this week', 'Space, animals and geography are the hottest categories right now…'],
    ['Skolen', 'Påminnelse: prøve fredag', 'Husk prøven i naturfag fredag kl. 08:30. Ta med kalkulator.'],
    ['Spotify', 'Your 2026 Wrapped is here', 'See your top artists, songs and genres of the year.'],
  ]
  return m.map(([from, subject, snippet], i) => ({ id: 'dm' + i, from, address: from, subject, snippet, ts: now - i * 3100 - 240, unread: i < 3 }))
}
function mockEvents(): CalEvent[] {
  const d = (o: number) => { const x = new Date(); x.setDate(x.getDate() + o); return isoDay(x) }
  return [
    { id: 'de1', title: 'Record 3 Shorts', day: d(0), time: '16:30', source: 'demo', note: 'Space + animals' },
    { id: 'de2', title: 'Football practice', day: d(0), time: '18:00', source: 'demo', location: 'Kunstgresset' },
    { id: 'de3', title: 'Upload long video', day: d(1), time: '15:00', source: 'demo' },
    { id: 'de4', title: 'Science test', day: d(4), time: '08:30', source: 'demo' },
    { id: 'de5', title: "Emma's birthday", day: d(6), time: '', source: 'demo' },
  ]
}
function mockFinance(): Dash['finance'] {
  const hist = walk(19800, 30, 0.03, 7, 0.004).map((v, i) => { const d = new Date(); d.setDate(d.getDate() - 29 + i); return { day: isoDay(d), v: Math.round(v) } })
  const d = (o: number) => { const x = new Date(); x.setDate(x.getDate() - o); return isoDay(x) }
  const txns: Txn[] = [
    { id: 't1', name: 'Rema 1000', category: 'Groceries', amount: -187, day: d(0) },
    { id: 't2', name: 'Vipps – Emma', category: 'Transfer', amount: 250, day: d(0) },
    { id: 't3', name: 'Spotify Premium', category: 'Subscriptions', amount: -69, day: d(1) },
    { id: 't4', name: 'Ruter', category: 'Transport', amount: -42, day: d(2) },
    { id: 't5', name: 'Deltidsjobb – lønn', category: 'Income', amount: 4850, day: d(3) },
    { id: 't6', name: 'Narvesen', category: 'Food', amount: -89, day: d(4) },
    { id: 't7', name: 'Steam', category: 'Games', amount: -199, day: d(6) },
  ]
  return { balance: hist[hist.length - 1].v, income: 6340, spent: 2185, savings: 12000, history: hist, txns }
}

/* ---------------- mapping from the local Python backend ---------------- */
type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any
const change = (a?: number, b?: number) => (a == null || b == null || !b ? null : ((a - b) / b) * 100)

function mapYouTube(s: Any): YouTube | null {
  const d = s?.youtube?.data
  if (!d?.kanal) return null
  const a = d.analytics || {}, s28 = a.siste28 || {}, p28 = a.forrige28 || {}
  const daily = (a.daglig || []).map((r: Any) => ({ day: r.day, views: r.views ?? 0, subs: (r.subscribersGained ?? 0) - (r.subscribersLost ?? 0) }))
  const net = (s28.subscribersGained ?? 0) - (s28.subscribersLost ?? 0), pnet = (p28.subscribersGained ?? 0) - (p28.subscribersLost ?? 0)
  return {
    live: true, channel: d.kanal.navn, subs: d.kanal.abonnenter, views: d.kanal.visninger ?? 0, videos: d.kanal.videoer ?? 0,
    views28: s28.views ?? 0, watchHours28: (s28.estimatedMinutesWatched ?? 0) / 60, avgDuration: s28.averageViewDuration ?? 0,
    likes28: s28.likes ?? 0, subsNet28: net,
    change: { views: change(s28.views, p28.views), watch: change(s28.estimatedMinutesWatched, p28.estimatedMinutesWatched), avgDuration: change(s28.averageViewDuration, p28.averageViewDuration), subs: change(net, pnet) },
    daily,
    list: (d.videoer || []).map((v: Any, i: number) => ({ id: v.id, title: v.tittel, views: v.visninger, likes: v.likes, comments: v.kommentarer, published: v.publisert, type: v.type === 'Lang' ? 'Long' : 'Short', thumb: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`, hue: (i * 57 + 340) % 360 })),
    error: s?.youtube?.feil?.melding,
  }
}

/* ---------------- provider ---------------- */
const Ctx = createContext<Dash | null>(null)

async function api(path: string, body?: unknown) {
  const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || String(r.status))
  return j
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [srv, setSrv] = useState<Any>(null)
  const bootVersion = useRef<number | null>(null)
  useEffect(() => {
    const v = srv?.oppdatering?.versjon
    if (typeof v !== 'number') return
    if (bootVersion.current === null) bootVersion.current = v
    else if (v !== bootVersion.current) location.reload() // a newer app version took over: load its page
  }, [srv?.oppdatering?.versjon])
  const [backend, setBackend] = useState(true)
  const [loading, setLoading] = useState(true)
  const [demoStocks, setDemoStocks] = useState<Stock[]>(mockStocks)
  const [localEvents, setLocalEvents] = useState<CalEvent[]>(() => JSON.parse(localStorage.getItem('gd.events') || '[]'))
  const demo = useRef({ yt: mockYouTube(), mail: mockMail(), events: mockEvents(), finance: mockFinance() })

  const load = useCallback(async () => {
    try { setSrv(await api('/api/state')); setBackend(true) } catch { setBackend(false) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    load(); const t = setInterval(load, 15000)
    const on = () => load() // the phone version tells us when fresh Google data has arrived
    window.addEventListener('gdw-update', on)
    return () => { clearInterval(t); window.removeEventListener('gdw-update', on) }
  }, [load])
  // while a Google login is waiting, check every 2 s so the result shows up right away
  const waiting = srv?.innlogging?.status === 'venter'
  useEffect(() => { if (!waiting) return; const t = setInterval(load, 2000); return () => clearInterval(t) }, [waiting, load])

  // demo prices tick so the page feels alive
  useEffect(() => {
    const t = setInterval(() => setDemoStocks((l) => l.map((s) => {
      const price = s.price * (1 + (Math.random() - 0.5) * 0.0025)
      const prev = s.price - s.change
      return { ...s, price, change: price - prev, changePct: ((price - prev) / prev) * 100, series: [...s.series.slice(1), price] }
    })), 3000)
    return () => clearInterval(t)
  }, [])

  const value = useMemo<Dash>(() => {
    const g: Google = {
      client: !!srv?.klient, loggedIn: !!srv?.innlogget, backend,
      access: { youtube: !!srv?.tilgang?.youtube, gmail: !!srv?.tilgang?.gmail, calendar: !!srv?.tilgang?.kalender },
      dataDir: srv?.datamappe, account: srv?.konto || '',
      login: { status: srv?.innlogging?.status || 'idle', message: srv?.innlogging?.melding || '', url: srv?.innlogging?.url || '' },
    }
    const yt = mapYouTube(srv) ?? { ...demo.current.yt, error: srv?.youtube?.feil?.melding }

    const realStocks: Stock[] = (srv?.aksjer?.liste || []).filter((s: Any) => !s.feil && s.pris != null).map((s: Any) => ({
      symbol: s.symbol, name: s.navn, price: s.pris, change: s.endring ?? 0, changePct: s.prosent ?? 0, currency: s.valuta || '', series: s.serie || [],
    }))
    const stocks = realStocks.length ? { live: true, list: realStocks, updated: srv.aksjer.hentet } : { live: false, list: demoStocks, error: srv?.feil?.stocks?.melding }

    const em = srv?.epost
    const mail = em ? {
      live: true, unread: em.uleste ?? em.eposter.filter((m: Any) => m.ulest).length,
      list: em.eposter.map((m: Any) => ({ id: m.id, from: m.fra, address: m.adresse, subject: m.emne, snippet: m.utdrag, ts: m.tid, unread: m.ulest, url: `https://mail.google.com/mail/u/0/#inbox/${m.traad}` })),
    } : { live: false, list: demo.current.mail, unread: demo.current.mail.filter((m) => m.unread).length, error: srv?.feil?.mail?.melding }

    const own: CalEvent[] = backend
      ? (srv?.kalender || []).map((e: Any) => ({ id: e.id, title: e.tittel, day: e.dato, time: e.tid || '', note: e.notat, source: 'local' as const }))
      : localEvents
    const goo: CalEvent[] = (srv?.gkal?.avtaler || []).map((e: Any) => {
      const d = new Date(e.start)
      return { id: e.id, title: e.tittel, day: e.heldag ? String(e.start).slice(0, 10) : isoDay(d), time: e.heldag ? '' : d.toTimeString().slice(0, 5), location: e.sted, url: e.lenke, source: 'google' as const }
    })
    let events = [...own, ...goo]
    if (!events.length && !g.access.calendar) events = demo.current.events
    events.sort((a, b) => (a.day + (a.time || '00:00')).localeCompare(b.day + (b.time || '00:00')))

    const actions: Dash['actions'] = {
      refresh: async () => { if (backend) await api('/api/refresh', {}); setTimeout(load, 2500) },
      addEvent: async (e) => {
        if (backend) { await api('/api/event', { tittel: e.title, dato: e.day, tid: e.time, notat: e.note }); await load() }
        else { const n = [...localEvents, { id: crypto.randomUUID(), ...e, source: 'local' as const }]; setLocalEvents(n); localStorage.setItem('gd.events', JSON.stringify(n)) }
      },
      deleteEvent: async (id) => {
        if (backend) { await api('/api/event/delete', { id }); await load() }
        else { const n = localEvents.filter((x) => x.id !== id); setLocalEvents(n); localStorage.setItem('gd.events', JSON.stringify(n)) }
      },
      login: async () => { await api('/api/login', {}); await load() },
      logout: async () => { await api('/api/logout', {}); await load() },
      uploadClient: async (text) => { await api('/api/client', text); await load() },
      saveTickers: async (t) => { await api('/api/settings', { aksjer: t }); await api('/api/refresh', {}); setTimeout(load, 3000) },
      saveClaudeKey: async (key) => { await api('/api/claude/key', { key }); await load() },
      setClaudeModel: async (model) => { await api('/api/claude/model', { model }); await load() },
      forgetClaudeKey: async () => { await api('/api/claude/forget', {}); await load() },
      setPersona: async (p) => { await api('/api/claude/persona', p); await load() },
      saveGeminiKey: async (key) => { await api('/api/gemini/key', { key }); await load() },
      setGeminiModel: async (model) => { await api('/api/gemini/model', { model }); await load() },
      forgetGeminiKey: async () => { await api('/api/gemini/forget', {}); await load() },
      setBrain: async (brain) => { await api('/api/brain', { brain }); await load() },
    }
    const c = srv?.claude
    const claude: ClaudeStatus = {
      available: !!c?.tilgjengelig && backend, hasKey: !!c?.nokkel, masked: c?.maskert || '', model: c?.modell || 'claude-opus-5-5',
      models: (c?.modeller || [{ id: 'claude-opus-5-5', navn: 'Claude Opus 5.5' }]).map((m: Any) => ({ id: m.id, name: m.navn })), importError: c?.importfeil || undefined,
      persona: c?.personlighet || '', defaultPersona: c?.standardPersonlighet ?? true, name: c?.assistentNavn || 'JARVIS',
      brain: c?.hjerne || 'auto', active: c?.aktiv || 'gemini', ready: false, activeModel: '',
      gemini: { hasKey: !!c?.gemini?.nokkel, masked: c?.gemini?.maskert || '', model: c?.gemini?.modell || 'gemini-3.8-flash', models: (c?.gemini?.modeller || []).map((m: Any) => ({ id: m.id, name: m.navn })) },
    }
    claude.ready = backend && (claude.active === 'gemini' ? claude.gemini.hasKey : claude.available && claude.hasKey)
    claude.activeModel = claude.active === 'gemini' ? (claude.gemini.models.find((m) => m.id === claude.gemini.model)?.name ?? claude.gemini.model) : (claude.models.find((m) => m.id === claude.model)?.name ?? claude.model)
    return { loading, google: g, yt, stocks, mail, events, finance: demo.current.finance, tickers: srv?.innstillinger?.aksjer || MOCK_STOCKS.map((s) => s[0]), claude, update: { version: srv?.oppdatering?.versjon ?? 0, latest: srv?.oppdatering?.siste ?? null, available: !!srv?.oppdatering?.tilgjengelig, notes: srv?.oppdatering?.notater || '', error: srv?.oppdatering?.feil ?? null, status: srv?.oppdatering?.status || 'idle', canRestart: !!srv?.oppdatering?.kanStarteOmIgjen }, actions }
  }, [srv, backend, loading, demoStocks, localEvents, load])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useDash() {
  const d = useContext(Ctx)
  if (!d) throw new Error('DataProvider missing')
  return d
}

/** Compact text snapshot of the dashboard that Claude can read as context. */
export function buildSnapshot(d: Dash) {
  const f = (n: number, dd = 0) => n.toLocaleString('en-US', { maximumFractionDigits: dd })
  const today = isoDay(new Date())
  const lines: string[] = []
  const y = d.yt
  lines.push(`YouTube channel "${y.channel}"${y.live ? '' : ' (DEMO/example data, not real)'}: ${y.subs ?? 'hidden'} subscribers, ${f(y.views)} total views, ${y.videos} videos.`)
  lines.push(`Last 28 days: ${f(y.views28)} views (${y.change.views == null ? 'n/a' : f(y.change.views, 1) + '%'} vs previous 28d), ${f(y.watchHours28)} watch hours, avg view ${f(y.avgDuration)}s, ${y.subsNet28 >= 0 ? '+' : ''}${y.subsNet28} net subscribers.`)
  lines.push('Latest videos: ' + y.list.slice(0, 8).map((v) => `"${v.title}" (${v.type}, ${v.published}, ${f(v.views)} views, ${f(v.likes)} likes)`).join('; '))
  lines.push(`Stocks${d.stocks.live ? '' : ' (DEMO prices)'}: ` + d.stocks.list.map((s) => `${s.symbol} ${f(s.price, 2)} ${s.currency} (${s.changePct >= 0 ? '+' : ''}${f(s.changePct, 2)}% today)`).join(', '))
  const ev = d.events.filter((e) => e.day >= today).slice(0, 10)
  lines.push('Upcoming calendar: ' + (ev.length ? ev.map((e) => `${e.day}${e.time ? ' ' + e.time : ''} ${e.title}`).join('; ') : 'nothing'))
  lines.push(`Inbox${d.mail.live ? '' : ' (DEMO)'}: ${d.mail.unread} unread. Latest: ` + d.mail.list.slice(0, 6).map((m) => `${m.from}: "${m.subject}"${m.unread ? ' (unread)' : ''}`).join('; '))
  lines.push(`Finance: bank not connected (demo numbers only).`)
  lines.push(`Local time Oslo: ${new Date().toLocaleString('en-GB', { timeZone: 'Europe/Oslo' })}; New York: ${new Date().toLocaleString('en-GB', { timeZone: 'America/New_York' })}.`)
  return lines.join('\n')
}
