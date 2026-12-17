import { useEffect, useRef } from 'react'
import { ColorType, CrosshairMode, LineStyle, createChart, type UTCTimestamp } from 'lightweight-charts'
import { priceDigits, toUnix } from '../lib/format'
import { symKey, type PositionView, type Row } from '../lib/model'

type Bar = { time: UTCTimestamp; open: number; high: number; low: number; close: number }

function moving(values: number[], period: number, ema: boolean): Array<number | null> {
  const out: Array<number | null> = []
  const k = 2 / (period + 1)
  let prev: number | null = null
  let seed = 0
  for (let i = 0; i < values.length; i++) {
    seed += values[i]
    if (i >= period) seed -= values[i - period]
    if (i < period - 1) {
      out.push(null)
      continue
    }
    const sma = seed / period
    if (!ema) {
      out.push(sma)
      continue
    }
    prev = prev == null ? sma : values[i] * k + prev * (1 - k)
    out.push(prev)
  }
  return out
}

function barsFor(candles: Row[], symbol: string): Bar[] {
  const key = symKey(symbol)
  const map = new Map<number, Bar>()
  for (const row of candles) {
    if (symKey(row.symbol) !== key) continue
    const time = toUnix(row.time)
    const open = Number(row.open)
    const high = Number(row.high)
    const low = Number(row.low)
    const close = Number(row.close)
    if (time == null || [open, high, low, close].some((value) => Number.isNaN(value))) continue
    map.set(time, { time: time as UTCTimestamp, open, high, low, close })
  }
  return [...map.values()].sort((a, b) => a.time - b.time)
}

export function CandleChart({
  symbol,
  candles,
  positions,
  quote,
  height = 460,
}: {
  symbol: string
  candles: Row[]
  positions: PositionView[]
  quote: number | null
  height?: number
}) {
  const host = useRef<HTMLDivElement>(null)
  const data = barsFor(candles, symbol)
  const signature = `${symbol}:${data.length}:${data.at(-1)?.time ?? 0}:${data.at(-1)?.close ?? ''}:${positions.map((item) => `${item.id}:${item.sl}:${item.tp}`).join(',')}:${quote ?? ''}`

  useEffect(() => {
    const node = host.current
    if (!node || data.length < 2) return
    const digits = priceDigits(symbol)
    const chart = createChart(node, {
      width: node.clientWidth || 640,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#8A90A0',
        fontFamily: '"JetBrains Mono", ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.07)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.07)', timeVisible: true, secondsVisible: false },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(214,178,110,0.35)', labelBackgroundColor: '#141720' },
        horzLine: { color: 'rgba(214,178,110,0.35)', labelBackgroundColor: '#141720' },
      },
      localization: { locale: 'de-DE' },
    })
    const series = chart.addCandlestickSeries({
      upColor: '#22C58B',
      downColor: '#E5535B',
      borderUpColor: '#22C58B',
      borderDownColor: '#E5535B',
      wickUpColor: '#22C58B',
      wickDownColor: '#E5535B',
      priceLineVisible: false,
      priceFormat: { type: 'price', precision: digits, minMove: 10 ** -digits },
    })
    series.setData(data)
    const closes = data.map((bar) => bar.close)
    const line = (period: number, ema: boolean, color: string, style: LineStyle) => {
      const points = moving(closes, period, ema)
        .map((value, index) => (value == null ? null : { time: data[index].time, value }))
        .filter((point): point is { time: UTCTimestamp; value: number } => point != null)
      if (points.length < 2) return
      chart.addLineSeries({ color, lineWidth: 1, lineStyle: style, priceLineVisible: false, lastValueVisible: false }).setData(points)
    }
    line(9, true, '#E8CB90', LineStyle.Solid)
    line(20, true, 'rgba(214,178,110,0.55)', LineStyle.Solid)
    line(20, false, 'rgba(138,144,160,0.7)', LineStyle.Dotted)
    const key = symKey(symbol)
    for (const position of positions) {
      if (symKey(position.symbol) !== key) continue
      if (position.entry != null) series.createPriceLine({ price: position.entry, color: '#E8CB90', lineWidth: 1, lineStyle: LineStyle.Solid, title: 'Einstieg', axisLabelVisible: true })
      if (position.sl != null) series.createPriceLine({ price: position.sl, color: '#E5535B', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'SL', axisLabelVisible: true })
      if (position.tp != null) series.createPriceLine({ price: position.tp, color: '#22C58B', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'TP', axisLabelVisible: true })
    }
    if (quote != null) series.createPriceLine({ price: quote, color: '#F5F3EE', lineWidth: 1, lineStyle: LineStyle.Dotted, title: 'Quote', axisLabelVisible: true })
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, data.length - 160), to: data.length + 3 })
    const observer = new ResizeObserver(() => chart.applyOptions({ width: node.clientWidth }))
    observer.observe(node)
    return () => {
      observer.disconnect()
      chart.remove()
    }
    // signature captures the inputs that should rebuild the chart
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, height])

  if (data.length < 2) {
    return (
      <div className="grid place-items-center text-center text-[13px] text-mute" style={{ height }}>
        Keine M15-Kerzen für dieses Paar im Datenbestand.
      </div>
    )
  }
  return <div ref={host} style={{ height }} />
}
