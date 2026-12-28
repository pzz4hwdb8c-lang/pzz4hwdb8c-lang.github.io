import { useEffect, useRef, useState } from 'react'
import { ColorType, CrosshairMode, LineStyle, createChart, type UTCTimestamp } from 'lightweight-charts'
import { priceDigits, toUnix } from '../lib/format'
import { isDarkTheme } from '../lib/theme'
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
  const [themeTick, setThemeTick] = useState(0)
  const signature = `${symbol}:${data.length}:${data.at(-1)?.time ?? 0}:${data.at(-1)?.close ?? ''}:${positions.map((item) => `${item.id}:${item.sl}:${item.tp}`).join(',')}:${quote ?? ''}:${themeTick}`

  useEffect(() => {
    const bump = () => setThemeTick((value) => value + 1)
    window.addEventListener('apollon-appearance', bump)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    media.addEventListener('change', bump)
    return () => {
      window.removeEventListener('apollon-appearance', bump)
      media.removeEventListener('change', bump)
    }
  }, [])

  useEffect(() => {
    const node = host.current
    if (!node || data.length < 2) return
    const digits = priceDigits(symbol)
    const dark = isDarkTheme()
    const chart = createChart(node, {
      width: node.clientWidth || 640,
      height,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: dark ? '#AEAEB2' : '#636366',
        fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", ui-sans-serif, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: dark ? 'rgba(84,84,88,0.45)' : 'rgba(60,60,67,0.08)' },
        horzLines: { color: dark ? 'rgba(84,84,88,0.45)' : 'rgba(60,60,67,0.08)' },
      },
      rightPriceScale: { borderColor: dark ? 'rgba(84,84,88,0.65)' : 'rgba(60,60,67,0.16)' },
      timeScale: { borderColor: dark ? 'rgba(84,84,88,0.65)' : 'rgba(60,60,67,0.16)', timeVisible: true, secondsVisible: false },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(0,122,255,0.35)', labelBackgroundColor: '#1C1C1E' },
        horzLine: { color: 'rgba(0,122,255,0.35)', labelBackgroundColor: '#1C1C1E' },
      },
      localization: { locale: 'de-DE' },
    })
    const series = chart.addCandlestickSeries({
      upColor: '#34C759',
      downColor: '#FF3B30',
      borderUpColor: '#34C759',
      borderDownColor: '#FF3B30',
      wickUpColor: '#34C759',
      wickDownColor: '#FF3B30',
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
    line(9, true, '#007AFF', LineStyle.Solid)
    line(20, true, 'rgba(88,86,214,0.85)', LineStyle.Solid)
    line(20, false, 'rgba(142,142,147,0.9)', LineStyle.Dotted)
    const key = symKey(symbol)
    for (const position of positions) {
      if (symKey(position.symbol) !== key) continue
      if (position.entry != null) series.createPriceLine({ price: position.entry, color: '#007AFF', lineWidth: 1, lineStyle: LineStyle.Solid, title: 'Einstieg', axisLabelVisible: true })
      if (position.sl != null) series.createPriceLine({ price: position.sl, color: '#FF3B30', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'SL', axisLabelVisible: true })
      if (position.tp != null) series.createPriceLine({ price: position.tp, color: '#34C759', lineWidth: 1, lineStyle: LineStyle.Dashed, title: 'TP', axisLabelVisible: true })
    }
    if (quote != null) series.createPriceLine({ price: quote, color: dark ? '#F5F5F7' : '#1C1C1E', lineWidth: 1, lineStyle: LineStyle.Dotted, title: 'Quote', axisLabelVisible: true })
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
