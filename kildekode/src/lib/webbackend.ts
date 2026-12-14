/**
 * Browser-only "backend" for the phone/web version (VITE_TARGET=web).
 * It answers the same /api/... calls as the PC app's Python server, but everything runs on the phone:
 * - JARVIS talks to Google Gemini directly (key stored only in this browser's localStorage)
 * - YouTube, Gmail and Google Calendar use Google sign-in (Google Identity Services, read-only scopes)
 * - Your own calendar events are stored on the phone
 * Nothing is ever sent to any server other than Google's own APIs.
 */
import { APP_CONTEXT, DEFAULT_NAME, DEFAULT_PERSONA } from './persona'

type Any = any // eslint-disable-line @typescript-eslint/no-explicit-any

const GEMINI = 'https://generativelanguage.googleapis.com/v1beta'
const YT_DATA = 'https://www.googleapis.com/youtube/v3'
const YT_ANALYTICS = 'https://youtubeanalytics.googleapis.com/v2/reports'
const GMAIL = 'https://gmail.googleapis.com/gmail/v1'
const GCAL = 'https://www.googleapis.com/calendar/v3'
const S_YT = 'https://www.googleapis.com/auth/youtube.readonly'
const S_YTA = 'https://www.googleapis.com/auth/yt-analytics.readonly'
const S_GMAIL = 'https://www.googleapis.com/auth/gmail.readonly'
const S_CAL = 'https://www.googleapis.com/auth/calendar.readonly'
const SCOPES = [S_YT, S_YTA, S_GMAIL, S_CAL].join(' ')
const PREFERRED = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-3-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest']

/* ---------------- storage ---------------- */
const LS = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('gdw.' + k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k: string, v: unknown) { if (v === undefined || v === null) localStorage.removeItem('gdw.' + k); else localStorage.setItem('gdw.' + k, JSON.stringify(v)) },
}
type Gem = { key?: string; auth?: 'header' | 'bearer'; models?: { id: string; navn: string }[]; model?: string }
type Tok = { token: string; exp: number; scope: string }

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const err = (message: string, status = 400) => json({ error: message }, status)

/* ---------------- Gemini ---------------- */
class GemErr extends Error { constructor(public code: number, public status: string, message: string) { super(message) } }

function gemHeaders(g: Gem): Record<string, string> {
  return g.auth === 'bearer' ? { Authorization: 'Bearer ' + g.key } : { 'x-goog-api-key': g.key! }
}
async function gemFetch(g: Gem, path: string, body?: unknown, signal?: AbortSignal) {
  let r: Response
  try {
    r = await fetch(GEMINI + path, { method: body ? 'POST' : 'GET', headers: { ...gemHeaders(g), 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new GemErr(0, 'NETWORK', 'network')
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}))
    const e = (Array.isArray(j) ? j[0]?.error : j?.error) || {}
    throw new GemErr(r.status, e.status || '', e.message || String(r.status))
  }
  return r
}
function friendly(e: unknown): string {
  if (e instanceof GemErr) {
    const m = (e.message || '').toLowerCase()
    if (e.status === 'NETWORK') return 'Fikk ikke kontakt med Google. Sjekk internett (noen skolenett blokkerer Google AI).'
    if (e.status === 'EMPTY') return 'Gemini sendte et tomt svar. Prøv igjen, eller velg en annen modell under Settings.'
    if ((m.includes('api key') && (m.includes('not valid') || m.includes('invalid'))) || e.code === 401 || e.status === 'UNAUTHENTICATED')
      return 'Gemini-nøkkelen ble avvist. Sjekk at du limte inn hele nøkkelen fra aistudio.google.com.'
    if (m.includes('location is not supported') || e.status === 'FAILED_PRECONDITION')
      return 'Google sier at gratisversjonen ikke er tilgjengelig der du er. Koble en betalingskonto til prosjektet i Google AI Studio (Billing).'
    if (e.code === 429 || e.status === 'RESOURCE_EXHAUSTED') return 'Gemini-grensen er brukt opp for nå. Vent litt og prøv igjen.'
    if (e.code === 404) return 'Den valgte Gemini-modellen finnes ikke på nøkkelen din. Velg en annen under Settings.'
    if (e.code === 403) return 'Nøkkelen har ikke tilgang til Gemini API. Lag en ny nøkkel i Google AI Studio.'
    if (e.code >= 500) return 'Gemini er overbelastet akkurat nå. Prøv igjen om litt.'
    return `Feil fra Gemini (${e.code}): ${e.message.slice(0, 300)}`
  }
  if ((e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError') return 'Gemini svarte ikke i tide. Sjekk internett og prøv igjen.'
  return 'Noe gikk galt: ' + String((e as Error)?.message || e).slice(0, 300)
}
function pickDefault(models: { id: string }[]) {
  const ids = models.map((m) => m.id)
  return PREFERRED.find((p) => ids.includes(p)) || ids.find((i) => i.includes('flash') && !i.includes('preview')) || ids[0] || 'gemini-3.8-flash'
}
async function listModels(g: Gem) {
  const r = await gemFetch(g, '/models?pageSize=200')
  const j = await r.json()
  return (j.models || []).filter((m: Any) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m: Any) => ({ id: String(m.name).split('/').pop()!, navn: m.displayName || m.name }))
    .filter((m: { id: string }) => m.id.startsWith('gemini') && !/(tts|image|embedding|live|transcribe|audio|banana|omni)/.test(m.id))
}
function gemStatus() {
  const g = LS.get<Gem>('gemini', {})
  const key = g.key || ''
  return { nokkel: !!key, maskert: key.length > 14 ? key.slice(0, 6) + '…' + key.slice(-4) : key ? 'lagret' : '', modell: g.model || pickDefault(g.models || []), modeller: g.models || [] }
}
function persona() { return (LS.get<string>('persona', '') || DEFAULT_PERSONA).trim() }
function systemPrompt() {
  return persona() + '\n\n' + APP_CONTEXT + '\n\n## Phone\nThe user is using the phone version of the dashboard. OneDrive, stock charts and Claude are only on the PC version.'
}
function brainStatus() {
  const name = LS.get<string>('name', '')
  return {
    tilgjengelig: false, importfeil: null, nokkel: false, maskert: '', modell: 'claude-opus-5-5', modeller: [],
    personlighet: persona(), standardPersonlighet: !LS.get<string>('persona', ''), assistentNavn: name || DEFAULT_NAME,
    hjerne: 'gemini', aktiv: 'gemini', gemini: gemStatus(),
  }
}

const convs = new Map<string, Any[]>()

function chatStream(body: Any): Response {
  const enc = new TextEncoder()
  const stream = new ReadableStream({
    async start(ctl) {
      const emit = (o: unknown) => ctl.enqueue(enc.encode(JSON.stringify(o) + '\n'))
      const g = LS.get<Gem>('gemini', {})
      const message = String(body.message || '').trim().slice(0, 20000)
      if (!g.key) { emit({ type: 'error', message: 'Legg inn en Gemini-nøkkel under Settings først.' }); ctl.close(); return }
      if (!message) { emit({ type: 'error', message: 'Tom melding.' }); ctl.close(); return }
      const model = gemStatus().modell
      const parts: Any[] = []
      if (body.share !== false && body.snapshot) parts.push({ text: `<dashboard_snapshot taken="${new Date().toISOString().slice(0, 16).replace('T', ' ')}">\n${String(body.snapshot).slice(0, 12000)}\n</dashboard_snapshot>` })
      if (body.voice) parts.push({ text: '<voice_mode>The user asked this out loud and your answer will be read aloud by a speech voice. Answer in 1-4 short spoken sentences. No Markdown, tables, lists, emoji or code. Write numbers so they read naturally.</voice_mode>' })
      parts.push({ text: message })
      const id = String(body.id || 'x').slice(0, 64)
      const history = convs.get(id) || []
      convs.set(id, history)
      history.push({ role: 'user', parts })
      const req: Any = { systemInstruction: { parts: [{ text: systemPrompt() }] }, contents: [...history], generationConfig: { maxOutputTokens: 8192 } }
      if (/^gemini-(3|4)/.test(model)) req.generationConfig.thinkingConfig = { thinkingLevel: 'low' }
      const answer: string[] = []
      let finish = ''
      const handle = (j: Any) => {
        if (j.error) throw new GemErr(j.error.code || 500, j.error.status || '', j.error.message || '')
        for (const c of j.candidates || []) {
          for (const p of c.content?.parts || []) {
            if (p.thought) emit({ type: 'thinking' })
            else if (p.text) { answer.push(p.text); emit({ type: 'text', text: p.text }) }
          }
          finish = c.finishReason || finish
        }
        if (j.promptFeedback?.blockReason) finish = 'SAFETY'
      }
      const streamOnce = async () => {
        const ac = new AbortController()
        let timer = setTimeout(() => ac.abort(), 35000)
        const r = await gemFetch(g, `/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, req, ac.signal)
        const reader = r.body!.getReader(), dec = new TextDecoder()
        let buf = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          clearTimeout(timer); timer = setTimeout(() => ac.abort(), 35000)
          buf += dec.decode(value, { stream: true })
          let nl
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1)
            if (line.startsWith('data:')) { try { handle(JSON.parse(line.slice(5))) } catch (e) { if (e instanceof GemErr) throw e } }
          }
        }
        clearTimeout(timer)
      }
      try {
        emit({ type: 'start', model })
        try { await streamOnce() } catch (e) {
          if (e instanceof GemErr && e.code === 400 && /think/i.test(e.message) && req.generationConfig.thinkingConfig) { delete req.generationConfig.thinkingConfig; await streamOnce() }
          else if (!answer.length && (e as Error).name === 'AbortError') {
            emit({ type: 'thinking' })
            const r = await gemFetch(g, `/models/${encodeURIComponent(model)}:generateContent`, req, AbortSignal.timeout(60000))
            handle(await r.json())
          } else throw e
        }
        if (!answer.length && ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'RECITATION'].includes(finish)) { history.pop(); emit({ type: 'refusal', message: 'Gemini valgte å ikke svare på dette.' }) }
        else if (!answer.length) throw new GemErr(0, 'EMPTY', 'empty')
        else { history.push({ role: 'model', parts: [{ text: answer.join('') }] }); emit({ type: 'done', model, stop_reason: finish }) }
      } catch (e) {
        if (history[history.length - 1]?.role === 'user') history.pop()
        emit({ type: 'error', message: friendly(e) })
      }
      ctl.close()
    },
  })
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson' } })
}

/* ---------------- Google sign-in (read-only) ---------------- */
declare global { interface Window { google?: Any } }
let tokenClient: Any = null
let pendingLogin: ((ok: boolean) => void) | null = null

function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  return new Promise((res, rej) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true
    s.onload = () => res(); s.onerror = () => rej(new Error('gis'))
    document.head.appendChild(s)
  })
}
async function prepareLogin() {
  const cid = LS.get<string>('clientId', '')
  if (!cid) return
  try {
    await loadGis()
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: cid, scope: SCOPES, include_granted_scopes: true,
      callback: (r: Any) => {
        if (r?.access_token) {
          LS.set('token', { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000, scope: r.scope || '' } as Tok)
          cache.errors = {}
          refreshGoogle(true)
        }
        pendingLogin?.(!!r?.access_token); pendingLogin = null
      },
      error_callback: () => { pendingLogin?.(false); pendingLogin = null },
    })
  } catch { tokenClient = null }
}
function token(): Tok | null {
  const t = LS.get<Tok | null>('token', null)
  return t && t.exp > Date.now() ? t : null
}

/* ---------------- Google data ---------------- */
const cache: { yt: Any; mail: Any; gcal: Any; ytAt: number; mailAt: number; gcalAt: number; busy: boolean; errors: Record<string, { melding: string }> } =
  { yt: LS.get('yt', null), mail: null, gcal: null, ytAt: 0, mailAt: 0, gcalAt: 0, busy: false, errors: {} }

async function gget(url: string, params: Record<string, string | number> = {}) {
  const t = token()
  if (!t) throw new Error('Ikke logget inn hos Google.')
  const u = new URL(url)
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v))
  const r = await fetch(u, { headers: { Authorization: 'Bearer ' + t.token } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) {
    if (r.status === 401) LS.set('token', null)
    throw new Error(j?.error?.message || `Google svarte ${r.status}`)
  }
  return j
}
const isoDur = (s = '') => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s); return m ? (+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0)) : 0 }
const day = (d: Date) => d.toISOString().slice(0, 10)
async function analytics(start: string, end: string, metrics: string, dimensions?: string) {
  const p: Record<string, string> = { ids: 'channel==MINE', startDate: start, endDate: end, metrics }
  if (dimensions) { p.dimensions = dimensions; p.sort = dimensions }
  const j = await gget(YT_ANALYTICS, p)
  const cols = (j.columnHeaders || []).map((c: Any) => c.name)
  return (j.rows || []).map((row: Any[]) => Object.fromEntries(row.map((v, i) => [cols[i], v])))
}
async function fetchYouTube() {
  const ch = await gget(YT_DATA + '/channels', { part: 'snippet,statistics,contentDetails', mine: 'true' })
  const c = ch.items?.[0]
  if (!c) throw new Error('Google-kontoen har ingen YouTube-kanal.')
  const st = c.statistics || {}
  const out: Any = { kanal: { id: c.id, navn: c.snippet?.title, opprettet: (c.snippet?.publishedAt || '').slice(0, 10), abonnenter: st.hiddenSubscriberCount ? null : +st.subscriberCount, visninger: +st.viewCount || 0, videoer: +st.videoCount || 0 }, videoer: [] }
  const up = c.contentDetails?.relatedPlaylists?.uploads
  if (up) {
    try {
      const pl = await gget(YT_DATA + '/playlistItems', { part: 'contentDetails', playlistId: up, maxResults: 50 })
      const ids = (pl.items || []).map((i: Any) => i.contentDetails.videoId)
      if (ids.length) {
        const vr = await gget(YT_DATA + '/videos', { part: 'snippet,statistics,contentDetails', id: ids.join(',') })
        out.videoer = (vr.items || []).map((v: Any) => {
          const sec = isoDur(v.contentDetails?.duration)
          return { id: v.id, tittel: v.snippet?.title, publisert: (v.snippet?.publishedAt || '').slice(0, 10), type: sec > 0 && sec <= 180 ? 'Short' : 'Lang', visninger: +v.statistics?.viewCount || 0, likes: +v.statistics?.likeCount || 0, kommentarer: +v.statistics?.commentCount || 0 }
        }).sort((a: Any, b: Any) => b.publisert.localeCompare(a.publisert))
      }
    } catch { /* empty channel */ }
  }
  try {
    const now = new Date(), d = (n: number) => day(new Date(now.getTime() - n * 864e5))
    const base = 'views,likes,comments,subscribersGained,subscribersLost,estimatedMinutesWatched,averageViewDuration'
    const [s28, p28, daily] = await Promise.all([analytics(d(27), d(0), base), analytics(d(55), d(28), base), analytics(d(27), d(0), 'views,likes,subscribersGained,subscribersLost', 'day')])
    out.analytics = { tilgjengelig: true, siste28: s28[0] || {}, forrige28: p28[0] || {}, daglig: daily }
  } catch { out.analytics = { tilgjengelig: false } }
  return out
}
async function fetchMail() {
  const lst = await gget(GMAIL + '/users/me/messages', { maxResults: 12, labelIds: 'INBOX' })
  const eposter = await Promise.all((lst.messages || []).map(async (m: Any) => {
    const u = new URL(`${GMAIL}/users/me/messages/${m.id}`)
    u.searchParams.set('format', 'metadata'); for (const h of ['From', 'Subject', 'Date']) u.searchParams.append('metadataHeaders', h)
    const d = await gget(u.toString())
    const h: Record<string, string> = Object.fromEntries((d.payload?.headers || []).map((x: Any) => [x.name.toLowerCase(), x.value]))
    const frm = h.from || ''
    return { id: d.id, traad: d.threadId, fra: frm.split('<')[0].trim().replace(/^"|"$/g, '') || frm, adresse: frm, emne: h.subject || '(uten emne)', utdrag: d.snippet || '', tid: Math.floor(+d.internalDate / 1000), ulest: (d.labelIds || []).includes('UNREAD') }
  }))
  let uleste = null
  try { uleste = (await gget(GMAIL + '/users/me/labels/INBOX')).messagesUnread } catch { /* ignore */ }
  return { hentet: Date.now() / 1000, eposter, uleste }
}
async function fetchCal() {
  const now = Date.now()
  const r = await gget(GCAL + '/calendars/primary/events', { timeMin: new Date(now - 31 * 864e5).toISOString(), timeMax: new Date(now + 62 * 864e5).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: 250 })
  return { hentet: now / 1000, avtaler: (r.items || []).map((e: Any) => ({ id: 'g_' + e.id, tittel: e.summary || '(uten tittel)', start: e.start?.dateTime || e.start?.date, heldag: !!e.start?.date, sted: e.location || '', lenke: e.htmlLink || '' })) }
}
async function refreshGoogle(force = false) {
  const t = token()
  if (!t || cache.busy) return
  cache.busy = true
  const now = Date.now()
  const jobs: Promise<void>[] = []
  if (t.scope.includes(S_YT) && (force || now - cache.ytAt > 60_000)) cache.ytAt = now, jobs.push(fetchYouTube().then((d) => { cache.yt = d; cache.ytAt = now; LS.set('yt', d); delete cache.errors.youtube }).catch((e) => { cache.errors.youtube = { melding: String(e.message) } }))
  if (t.scope.includes(S_GMAIL) && (force || now - cache.mailAt > 60_000)) cache.mailAt = now, jobs.push(fetchMail().then((d) => { cache.mail = d; cache.mailAt = now; delete cache.errors.mail }).catch((e) => { cache.errors.mail = { melding: String(e.message) } }))
  if (t.scope.includes(S_CAL) && (force || now - cache.gcalAt > 300_000)) cache.gcalAt = now, jobs.push(fetchCal().then((d) => { cache.gcal = d; cache.gcalAt = now }).catch(() => {}))
  await Promise.all(jobs)
  cache.busy = false
  if (jobs.length) window.dispatchEvent(new Event('gdw-update'))
}

/* ---------------- state ---------------- */
type Ev = { id: string; tittel: string; dato: string; tid: string; notat: string }
function state() {
  const t = token()
  refreshGoogle()
  return {
    klient: !!LS.get('clientId', ''), innlogget: !!t, web: true, konto: '', innlogging: { status: 'idle' },
    tilgang: { youtube: !!t?.scope.includes(S_YT), gmail: !!t?.scope.includes(S_GMAIL), kalender: !!t?.scope.includes(S_CAL) },
    youtube: { data: cache.yt, feil: cache.errors.youtube || null }, epost: t ? cache.mail : null, gkal: t ? cache.gcal : null,
    aksjer: null, feil: cache.errors, kalender: LS.get<Ev[]>('events', []), innstillinger: { aksjer: LS.get('tickers', null) },
    datamappe: 'this phone', claude: brainStatus(),
  }
}

/* ---------------- router ---------------- */
async function route(path: string, method: string, body: Any): Promise<Response> {
  const p = path.split('?')[0]
  switch (p) {
    case '/api/state': return json(state())
    case '/api/refresh': cache.ytAt = cache.mailAt = cache.gcalAt = 0; refreshGoogle(true); return json({ ok: true })
    case '/api/event': {
      const ev = LS.get<Ev[]>('events', [])
      ev.push({ id: crypto.randomUUID(), tittel: String(body.tittel || '').slice(0, 200), dato: String(body.dato || ''), tid: String(body.tid || ''), notat: String(body.notat || '').slice(0, 1000) })
      LS.set('events', ev); return json({ ok: true })
    }
    case '/api/event/delete': LS.set('events', LS.get<Ev[]>('events', []).filter((e) => e.id !== body.id)); return json({ ok: true })
    case '/api/settings': if (Array.isArray(body.aksjer)) LS.set('tickers', body.aksjer); return json({ ok: true })
    case '/api/client': {
      let cid = ''
      try { const j = JSON.parse(body); cid = (j.web || j.installed || {}).client_id || j.client_id || '' } catch { cid = String(body || '').trim() }
      if (!/\.apps\.googleusercontent\.com$/.test(cid)) return err('Fant ingen Client ID. Lim inn Client ID-en (slutter på .apps.googleusercontent.com) fra en «Web application»-klient.')
      LS.set('clientId', cid); await prepareLogin(); return json({ ok: true })
    }
    case '/api/login': {
      if (!tokenClient) await prepareLogin()
      if (!tokenClient) return err('Google-innlogging kunne ikke lastes. Sjekk internett.')
      const done = new Promise<boolean>((res) => { pendingLogin = res })
      tokenClient.requestAccessToken({ prompt: token() ? '' : 'consent' })
      const ok = await done
      return ok ? json({ ok: true }) : err('Innloggingen ble avbrutt.')
    }
    case '/api/logout': {
      const t = token()
      if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.token, () => {})
      LS.set('token', null); cache.mail = cache.gcal = null; return json({ ok: true })
    }
    case '/api/claude/chat': return chatStream(body)
    case '/api/claude/reset': convs.delete(String(body.id || '')); return json({ ok: true })
    case '/api/claude/persona': {
      if (body.reset) { LS.set('persona', null); LS.set('name', null) }
      else {
        if (body.persona != null) { const t = String(body.persona).trim().slice(0, 20000); LS.set('persona', t && t !== DEFAULT_PERSONA ? t : null) }
        if (body.name != null) { const n = String(body.name).trim().slice(0, 30); LS.set('name', n && n !== DEFAULT_NAME ? n : null) }
      }
      return json(brainStatus())
    }
    case '/api/brain': return json(brainStatus())
    case '/api/gemini/key': {
      const key = String(body.key || '').trim()
      if (key.startsWith('sk-ant-')) return err('Dette er en Claude-nøkkel. På mobilen brukes Gemini.')
      if (key.length < 20 || /\s/.test(key)) return err('Det ser ikke ut som en hel nøkkel. Kopier den på nytt fra aistudio.google.com/apikey.')
      let last: unknown = null
      for (const auth of ['header', 'bearer'] as const) {
        try {
          const models = await listModels({ key, auth })
          const g: Gem = { ...LS.get<Gem>('gemini', {}), key, auth, models }
          if (!models.some((m: { id: string }) => m.id === g.model)) g.model = pickDefault(models)
          LS.set('gemini', g); return json(brainStatus())
        } catch (e) { last = e; if (!(e instanceof GemErr) || ![400, 401, 403].includes(e.code)) break }
      }
      return err(friendly(last))
    }
    case '/api/gemini/model': { const g = LS.get<Gem>('gemini', {}); g.model = String(body.model || ''); LS.set('gemini', g); return json(brainStatus()) }
    case '/api/gemini/forget': LS.set('gemini', null); return json(brainStatus())
    case '/api/gemini/test': {
      const g = LS.get<Gem>('gemini', {})
      if (!g.key) return json({ ok: false, melding: 'Ingen Gemini-nøkkel lagret.' })
      const model = gemStatus().modell, t0 = performance.now()
      try {
        await gemFetch(g, `/models/${encodeURIComponent(model)}:generateContent`, { contents: [{ role: 'user', parts: [{ text: 'Reply with the single word OK.' }] }], generationConfig: { maxOutputTokens: 50 } }, AbortSignal.timeout(60000))
        const ms = Math.round(performance.now() - t0)
        return json({ ok: true, ms, melding: `${model} svarte på ${(ms / 1000).toFixed(1)} s ✓` })
      } catch (e) { return json({ ok: false, melding: friendly(e) }) }
    }
    case '/api/onedrive': return json({ rotter: [] })
    case '/api/stock': return err('Aksjegrafer finnes bare i PC-versjonen.', 404)
    default:
      void method
      return err('Ikke tilgjengelig på mobilen.', 404)
  }
}

/** Installs the shim: any fetch('/api/...') is answered on the phone. */
export function installWebBackend() {
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (!url.startsWith('/api/')) return real(input, init)
    const method = (init?.method || 'GET').toUpperCase()
    let body: Any = {}
    if (init?.body && typeof init.body === 'string') { try { body = url.startsWith('/api/client') ? init.body : JSON.parse(init.body) } catch { body = init.body } }
    return route(url, method, body)
  }
  prepareLogin()
}
