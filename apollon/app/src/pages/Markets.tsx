import { useState } from 'react'
import { CandleChart } from '../components/CandleChart'
import { Chip, Empty, Panel } from '../components/ui'
import { cx, formatBerlin, num, plain, price, priceDigits } from '../lib/format'
import {
  SYMBOLS,
  forexSession,
  indicatorRows,
  marketQuote,
  toneForText,
  type DeskData,
  type PositionView,
} from '../lib/model'

export function Markets({ now, data, positions }: { now: Date; data: DeskData; positions: PositionView[] }) {
  const [symbol, setSymbol] = useState<string>('AUDUSD')
  const session = forexSession(now)
  const quote = marketQuote(data.markets, symbol)
  const quotePrice = num(quote?.price ?? quote?.bid ?? quote?.last)
  const digits = priceDigits(symbol)
  const display = SYMBOLS.find((item) => item.symbol === symbol)?.display ?? symbol

  return (
    <div className="page-enter space-y-6">
      <div className="no-scrollbar flex w-full max-w-full gap-3 overflow-x-auto pb-1">
        {SYMBOLS.map((item) => {
          const row = marketQuote(data.markets, item.symbol)
          const change = num(row?.change_pct ?? row?.change)
          const up = (change ?? 0) >= 0
          const active = item.symbol === symbol
          return (
            <button key={item.symbol} type="button" onClick={() => setSymbol(item.symbol)} className={cx('panel card-hover min-w-[168px] p-4 text-left', active && 'ring-2 ring-[var(--accent)]')}>
              <div className="text-[13px] font-medium">{item.display}</div>
              <div className="num mt-2 text-[20px]">{price(num(row?.price ?? row?.bid ?? row?.last), priceDigits(item.symbol))}</div>
              <div className={cx('num mt-1 text-[12px]', change == null ? 'text-mute' : up ? 'pos' : 'neg')}>
                {change == null ? '—' : `${up && change > 0 ? '+' : ''}${plain(change, 3)} %`}
              </div>
            </button>
          )
        })}
      </div>

      <Panel
        eyebrow="M15 · Yahoo Finance · DELAYED"
        title={display}
        right={<span className="text-[12px] text-mute">{String(quote?.data_status || 'Verzögert')}{quote?.source_ts ? ` · ${formatBerlin(quote.source_ts, 'short')}` : ''}</span>}
        bodyClass="px-2 pb-3 sm:px-4"
      >
        <CandleChart symbol={symbol} candles={data.candles} positions={positions} quote={quotePrice} />
        <div className="px-3 pt-3 text-[12px] text-mute">EMA 9 in Blau, EMA 20 in Indigo, SMA 20 gepunktet. Einstieg, Stop und Ziel aus offenen Positionen.</div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-3">
        {['M15', 'H1', 'H4'].map((tf, index) => {
          const row = indicatorRows(data.indicators, symbol, tf)
          const signal = String(row?.signal || row?.trend || '')
          return (
            <Panel key={tf} eyebrow={`Indikatoren · ${tf}`} title={display} delay={index * 50} right={signal ? <Chip tone={toneForText(signal)}>{signal}</Chip> : undefined}>
              {row ? (
                <div>
                  <dl className="grid grid-cols-2 gap-x-5 gap-y-2 text-[13px]">
                    {[
                      ['Kurs', price(num(row.price), digits)],
                      ['RSI 14', plain(num(row.rsi14), 1)],
                      ['EMA 9', price(num(row.ema9), digits)],
                      ['EMA 20', price(num(row.ema20), digits)],
                      ['SMA 9', price(num(row.sma9), digits)],
                      ['SMA 20', price(num(row.sma20), digits)],
                      ['RSI 30', plain(num(row.rsi30), 1)],
                      ['Trend', String(row.trend || row.signal || '—')],
                    ].map(([label, value]) => (
                      <div key={label} className="flex items-baseline justify-between border-b border-separator pb-1.5">
                        <dt className="text-mute">{label}</dt>
                        <dd className="num">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  {Array.isArray(row.reasons) && row.reasons.length > 0 && (
                    <ul className="mt-3 space-y-1 text-[12.5px] text-ink/75">
                      {row.reasons.slice(0, 4).map((reason, reasonIndex) => (
                        <li key={reasonIndex}>· {String(reason)}</li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 text-[11px] text-mute">
                    {String(row.source || 'Indikatoren')} · {row.candle_time ? formatBerlin(row.candle_time, 'short') : '—'}
                    {row.data_status ? ` · ${String(row.data_status)}` : ''}
                  </div>
                </div>
              ) : (
                <Empty title="Keine Indikatordaten" hint="EMA, RSI und Trend erscheinen, sobald die Zeiteinheit synchronisiert ist." />
              )}
            </Panel>
          )
        })}
      </div>

      <Panel eyebrow="Scan" title="Signale je Paar" bodyClass="overflow-x-auto px-2 pb-3">
        <table className="tbl">
          <thead>
            <tr>
              <th>Paar</th>
              <th>M15</th>
              <th>H1</th>
              <th>H4</th>
              <th className="r">RSI 14</th>
              <th className="r">Stand</th>
            </tr>
          </thead>
          <tbody>
            {SYMBOLS.map((item) => {
              const h1 = indicatorRows(data.indicators, item.symbol, 'H1')
              return (
                <tr key={item.symbol}>
                  <td className="font-medium">{item.display}</td>
                  {['M15', 'H1', 'H4'].map((tf) => {
                    const row = indicatorRows(data.indicators, item.symbol, tf)
                    const signal = String(row?.signal || '')
                    return <td key={tf}>{signal ? <Chip tone={toneForText(signal)}>{signal}</Chip> : <span className="text-mute">—</span>}</td>
                  })}
                  <td className="r num">{plain(num(h1?.rsi14), 1)}</td>
                  <td className="r num">{h1?.candle_time ? formatBerlin(h1.candle_time, 'time') : '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </Panel>

      <Panel eyebrow="Sessions · Europe/Berlin" title={session.open ? 'Forex geöffnet' : 'Forex geschlossen'}>
        <div className="grid gap-5 md:grid-cols-3">
          {session.sessions.map((item) => (
            <div key={item.name}>
              <div className="mb-2 flex justify-between text-[13px]">
                <span className={item.active ? 'text-ink' : 'text-mute'}>{item.name}</span>
                <span className="num text-mute">{item.startLabel}–{item.endLabel}</span>
              </div>
              <div className={cx('bar', item.active && 'warn')}>
                <i style={{ width: `${(item.progress * 100).toFixed(1)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  )
}
