import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { EMPTY_DESK, readDeskMap, type DeskData, type Row } from './model'

const LIVE_TABLES = [
  'account_snapshots',
  'positions',
  'indicators',
  'analyses',
  'news',
  'risk_status',
  'desk_status',
  'markets',
  'activity_log',
  'department_entries',
  'department_docs',
] as const

async function loadCandles(): Promise<Row[]> {
  const page = 1000
  const rows: Row[] = []
  for (let from = 0; from < 12000; from += page) {
    const { data, error } = await supabase
      .from('candles')
      .select('symbol,tf,time,open,high,low,close')
      .eq('tf', 'M15')
      .order('time', { ascending: true })
      .range(from, from + page - 1)
    if (error) throw error
    if (!data?.length) break
    rows.push(...(data as Row[]))
    if (data.length < page) break
  }
  return rows
}

export function useDesk(enabled: boolean) {
  const [data, setData] = useState<DeskData>(EMPTY_DESK)
  const [live, setLive] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<number | null>(null)

  const loadCore = useCallback(async () => {
    const [snapshots, positions, trades, indicators, analyses, news, risk, desk, markets, activity, entries, docs] =
      await Promise.all([
        supabase.from('account_snapshots').select('*').order('checked_at', { ascending: false }).limit(300),
        supabase.from('positions').select('*').order('checked_at', { ascending: false }),
        supabase.from('trades').select('*').order('id', { ascending: true }),
        supabase.from('indicators').select('*'),
        supabase.from('analyses').select('*').order('created_at', { ascending: false }),
        supabase.from('news').select('*').order('created_at', { ascending: false }).limit(120),
        supabase.from('risk_status').select('*').order('updated_at', { ascending: false }).limit(1),
        supabase.from('desk_status').select('*'),
        supabase.from('markets').select('*'),
        supabase.from('activity_log').select('*').order('occurred_at', { ascending: false }).limit(120),
        supabase.from('department_entries').select('*').order('occurred_at', { ascending: false, nullsFirst: false }).limit(200),
        supabase.from('department_docs').select('*'),
      ])
    const failed = [snapshots, positions, trades, indicators, analyses, news, risk, desk, markets, activity, entries, docs].find((item) => item.error)
    setError(failed?.error ? failed.error.message : null)
    setData((prev) => ({
      ...prev,
      loaded: true,
      snapshots: snapshots.error ? prev.snapshots : ((snapshots.data as Row[]) ?? []),
      positions: positions.error ? prev.positions : ((positions.data as Row[]) ?? []),
      trades: trades.error ? prev.trades : ((trades.data as Row[]) ?? []),
      indicators: indicators.error ? prev.indicators : ((indicators.data as Row[]) ?? []),
      analyses: analyses.error ? prev.analyses : ((analyses.data as Row[]) ?? []),
      news: news.error ? prev.news : ((news.data as Row[]) ?? []),
      risk: risk.error ? prev.risk : ((risk.data?.[0] as Row) ?? null),
      desk: desk.error ? prev.desk : readDeskMap(desk.data as Row[]),
      markets: markets.error ? prev.markets : ((markets.data as Row[]) ?? []),
      activity: activity.error ? prev.activity : ((activity.data as Row[]) ?? []),
      entries: entries.error ? prev.entries : ((entries.data as Row[]) ?? []),
      docs: docs.error ? prev.docs : ((docs.data as Row[]) ?? []),
    }))
  }, [])

  const loadChart = useCallback(async () => {
    try {
      const candles = await loadCandles()
      setData((prev) => ({ ...prev, candles }))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kerzen konnten nicht geladen werden.')
    }
  }, [])

  const refresh = useCallback(async () => {
    await Promise.all([loadCore(), loadChart()])
  }, [loadCore, loadChart])

  useEffect(() => {
    if (!enabled) return
    void refresh()
    const schedule = () => {
      if (timer.current) window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        void loadCore()
      }, 600)
    }
    const channel = supabase.channel('apollon-desk')
    for (const table of LIVE_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule)
    }
    channel.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'trades' }, schedule)
    channel.subscribe((status) => setLive(status === 'SUBSCRIBED'))
    const interval = window.setInterval(() => {
      void refresh()
    }, 120000)
    return () => {
      if (timer.current) window.clearTimeout(timer.current)
      window.clearInterval(interval)
      void supabase.removeChannel(channel)
    }
  }, [enabled, loadCore, refresh])

  return { data, live, error, refresh }
}
