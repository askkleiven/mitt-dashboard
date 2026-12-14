import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { useDash } from '../lib/data'
import { fmt } from '../lib/format'
import { CardTitle, DemoTag, Glass } from '../components/Glass'
import { Sparkline } from '../components/Sparkline'
import { AnimatedNumber } from '../components/AnimatedNumber'
import { useUI } from '../lib/ui'

export function Markets() {
  const { stocks, tickers, actions, google } = useDash()
  const [text, setText] = useState(tickers.join(', '))
  const [saved, setSaved] = useState(false)
  const { openStock } = useUI()
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {stocks.list.map((s, i) => {
          const up = s.changePct >= 0
          return (
            <Glass key={s.symbol} delay={0.04 * i} accent={i === 0} className="cursor-pointer p-5" onClick={() => openStock(s.symbol)}>
              <div className="flex items-start justify-between">
                <div><div className="text-[15px] font-semibold">{s.name}</div><div className="text-[11.5px] text-white/50">{s.symbol} · {s.currency}</div></div>
                <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-semibold ${i === 0 ? 'bg-white text-rose-600' : up ? 'bg-emerald-400/15 text-emerald-400' : 'bg-rose-400/15 text-rose-400'}`}>
                  {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{fmt(Math.abs(s.changePct), 2)}%
                </span>
              </div>
              <div className="mt-4 text-[32px] font-extrabold tracking-tight"><AnimatedNumber value={s.price} format={(n) => fmt(n, s.price >= 1000 ? 0 : 2)} /></div>
              <div className={`text-[12px] font-medium ${i === 0 ? 'text-white/80' : up ? 'text-emerald-400' : 'text-rose-400'}`}>{s.change >= 0 ? '+' : ''}{fmt(s.change, 2)} today</div>
              <div className="mt-3"><Sparkline data={s.series} width={400} height={80} color={i === 0 ? '#fff' : up ? '#34d399' : '#fb7185'} points={48} /></div>
            </Glass>
          )
        })}
      </div>
      <Glass hover={false} delay={0.2} className="p-6">
        <CardTitle right={<DemoTag show={!stocks.live} label={google.backend ? 'Demo prices' : 'Demo'} />}>Watchlist</CardTitle>
        <p className="mb-3 text-[12.5px] text-white/55">Tickers separated by commas. Oslo Børs ends in <b>.OL</b> (EQNR.OL, DNB.OL). Indexes: ^GSPC, ^IXIC, OSEBX.OL. Crypto: BTC-USD. Currency: USDNOK=X.</p>
        <div className="flex gap-3">
          <input className="field" value={text} onChange={(e) => { setText(e.target.value); setSaved(false) }} />
          <button onClick={async () => { await actions.saveTickers(text.split(/[,\s;]+/).filter(Boolean)); setSaved(true) }} className="shrink-0 rounded-full bg-gradient-to-r from-rose-400 to-rose-600 px-6 text-[13px] font-semibold">{saved ? 'Saved ✓' : 'Save'}</button>
        </div>
        <p className="mt-3 text-[11.5px] text-white/40">Prices from Yahoo Finance (free, no key), Stooq as backup. Updated every minute, may be 15–20 min delayed. {stocks.error && <span className="text-amber-200/80">{stocks.error}</span>} For information only, not investment advice.</p>
      </Glass>
    </div>
  )
}
