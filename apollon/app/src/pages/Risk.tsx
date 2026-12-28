import { Chip, Empty, Meter, ModeBadge, Panel } from '../components/ui'
import { asFraction, eur, formatBerlin, pct, plain } from '../lib/format'
import { analysisChain, capitalNote, primaryAccount, SYMBOLS, symbolLabel, toneForText, type AccountView, type DeskData, type RiskView } from '../lib/model'

export function Risk({ account, risk, data }: { account: AccountView; risk: RiskView; data: DeskData }) {
  const chain = analysisChain(data.desk)
  const equity = account.equity
  const dailyUsed = equity && account.dayPnl != null && account.dayPnl < 0 ? Math.abs(account.dayPnl) / equity : 0
  const steps = risk.approvalChain.split('→').map((step) => step.trim()).filter(Boolean)
  const metrics: Array<[string, unknown]> = risk.metrics
    ? [
        ['Märkte', (risk.metrics.markets_examined as { count?: unknown } | undefined)?.count ?? risk.metrics.markets_examined],
        ['Analysen', risk.metrics.analyses_opened],
        ['Vollständig', risk.metrics.complete_analyses],
        ['Kandidaten', risk.metrics.candidates_reviewed],
        ['Freigaben', (risk.metrics.risk_verdicts as { freigabe?: unknown } | undefined)?.freigabe],
        ['Blocks', (risk.metrics.risk_verdicts as { block?: unknown } | undefined)?.block],
        ['Ausgeführt', risk.metrics.trades_executed],
        ['Drawdown', risk.metrics.drawdown ? `${eur(Number((risk.metrics.drawdown as { max_eur?: unknown }).max_eur))} · ${pct(asFraction((risk.metrics.drawdown as { max_pct?: unknown }).max_pct, 0), 1)}` : '—'],
      ]
    : []
  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-wrap gap-2">
        <ModeBadge mode={risk.mode} account={primaryAccount(risk.accounts)} />
        <Chip tone={risk.liveUnlocked ? 'neg' : 'pos'}>{risk.liveUnlocked ? 'Engine freigeschaltet' : 'Engine gesperrt'}</Chip>
        <Chip tone={risk.killSwitch ? 'neg' : ''}>Kill-Switch {risk.killSwitch ? `aktiv${risk.killReason ? ` · ${risk.killReason}` : ''}` : 'inaktiv'}</Chip>
        <Chip><span className="num">Startkapital {eur(risk.baseEquity)}</span></Chip>
      </div>

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-7" eyebrow="Auslastung" title="Offenes Risiko" right={<span className="text-[12px] text-mute">{risk.exposure.count} offen</span>}>
          <div className="space-y-5">
            <Meter label="Gesamtrisiko offen" value={risk.exposure.total} max={risk.totalMax} caption={`${pct(risk.exposure.total, 1)} / ${pct(risk.totalMax, 0)}`} tone={risk.exposure.total > risk.totalMax ? 'neg' : ''} />
            <Meter label="Risiko je Trade" value={risk.exposure.perTrade} max={risk.perTradeMax} caption={`${pct(risk.exposure.perTrade, 1)} / ${pct(risk.perTradeMax, 0)}`} />
            <Meter label="AUD Long" value={risk.exposure.audLong} max={risk.audMax} caption={`${pct(risk.exposure.audLong, 1)} / ${pct(risk.audMax, 0)}`} />
            <Meter label="AUD Short" value={risk.exposure.audShort} max={risk.audMax} caption={`${pct(risk.exposure.audShort, 1)} / ${pct(risk.audMax, 0)}`} />
            <Meter label="Offene Trades" value={risk.exposure.count} max={risk.maxOpen} caption={`${risk.exposure.count} / ${risk.maxOpen}`} />
            <Meter label="Tagesverlust" value={dailyUsed} max={risk.dailyLoss} caption={`${pct(dailyUsed, 1)} / ${pct(risk.dailyLoss, 0)}`} tone={dailyUsed > risk.dailyLoss ? 'neg' : ''} />
          </div>
          {risk.exposure.orders.length > 0 && (
            <table className="tbl mt-6">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Paar</th>
                  <th className="r">Risiko</th>
                </tr>
              </thead>
              <tbody>
                {risk.exposure.orders.map((order, index) => (
                  <tr key={index}>
                    <td>{String(order.order_id || order.id || '—')}</td>
                    <td>{symbolLabel(order.symbol)}</td>
                    <td className="r num">{pct(asFraction(order.risk_pct ?? order.risk, 0), 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel className="xl:col-span-5" eyebrow="Governance" title="Aktive Regeln" right={<Chip>{risk.source}</Chip>}>
          <dl className="divide-y divide-separator text-[13.5px]">
            {[
              ['Konto', `#${risk.accounts.join(', #')}`, ''],
              ['Startkapital', eur(risk.baseEquity), ''],
              ['Zielkapital', eur(risk.targetEquity), ''],
              ['Mindestlot', `${plain(risk.minLot, 2)} Lot`, ''],
              ['Gesamtrisiko', `max. ${pct(risk.totalMax, 0)}`, equity == null ? '' : `≈ ${eur(equity * risk.totalMax)}`],
              ['Je Trade', `max. ${pct(risk.perTradeMax, 0)}`, equity == null ? '' : `≈ ${eur(equity * risk.perTradeMax)}`],
              ['AUD gleiche Richtung', `max. ${pct(risk.audMax, 0)}`, ''],
              ['Tagesverlustlimit', pct(risk.dailyLoss, 0), ''],
              ['Offene Trades', `max. ${risk.maxOpen}`, ''],
              ['CRV', `mindestens 1:${plain(risk.crvMin, 0)}`, ''],
              ['Stop-Loss', 'Pflicht, wird nicht erweitert', ''],
              ['Live-Handel', risk.liveUnlocked ? 'freigeschaltet' : 'gesperrt', ''],
            ].map(([label, value, extra]) => (
              <div key={label} className="flex items-start justify-between gap-4 py-2.5">
                <dt className="text-mute">{label}</dt>
                <dd className="text-right">
                  <span className="num text-ink">{value}</span>
                  {extra && <span className="num mt-0.5 block text-[11px] text-mute">{extra}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <Panel eyebrow="Kette" title="Analyse-Kette" right={<span className="text-[12px] text-mute">DESK</span>} bodyClass={chain.length ? 'overflow-x-auto px-2 pb-3' : 'px-5 pb-5'}>
        {chain.length === 0 ? (
          <Empty title="Noch keine Analyse-Kette" hint="Einträge mit DESK-Kennung erscheinen hier, sobald sie im Desk-Status liegen." />
        ) : (
          <table className="tbl">
            <thead>
              <tr>
                <th>ID</th>
                <th>Paar</th>
                <th>Seite</th>
                <th>Status</th>
                <th>Stationen</th>
                <th>Zeit</th>
              </tr>
            </thead>
            <tbody>
              {chain.map((row) => (
                <tr key={row.id}>
                  <td className="num text-gold-2">{row.id}</td>
                  <td>{row.symbol}</td>
                  <td>{row.side}</td>
                  <td>{row.status ? <Chip tone={toneForText(row.status)}>{row.status}</Chip> : '—'}</td>
                  <td className="max-w-[420px] text-[12.5px] text-ink/80">
                    {row.stages.length === 0 ? '—' : row.stages.map((stage) => `${stage.label}${stage.verdict ? `: ${stage.verdict}` : ''}${stage.text ? ` — ${stage.text}` : ''}`).join(' · ')}
                  </td>
                  <td className="num whitespace-nowrap">{formatBerlin(row.updatedAt, 'short')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>

      <Panel eyebrow="Freigabe" title="Entscheidungskette">
        <ol className="grid gap-3 md:grid-cols-3">
          {steps.map((step, index) => (
            <li key={step} className="rounded-xl border border-separator bg-canvas p-4">
              <div className="num text-[11px] text-gold-2">0{index + 1}</div>
              <div className="mt-2 text-[14px] leading-snug">{step}</div>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel eyebrow="Universum" title="Erlaubte Paare">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {SYMBOLS.map((item) => {
            const allowed = risk.pairs.includes(item.symbol)
            return (
              <div key={item.symbol} className={allowed ? 'rounded-xl border border-gold/35 p-4' : 'rounded-xl border border-separator p-4 opacity-50'}>
                <div className="font-medium">{item.display}</div>
                <div className="mt-1 text-[12px] text-mute">{allowed ? 'freigegeben' : 'gesperrt'}</div>
              </div>
            )
          })}
        </div>
      </Panel>

      <div className="rounded-2xl border border-gold/30 bg-gold/5 px-5 py-4 text-[13.5px] leading-relaxed text-ink/85">
        <span className="text-gold-2">Kleines Konto. </span>
        {capitalNote(risk)}
      </div>

      {risk.note && (
        <div className="rounded-2xl border border-gold/30 bg-gold/5 px-5 py-4 text-[13.5px] leading-relaxed text-ink/85">
          <span className="text-gold-2">Hinweis der Regeln. </span>
          {String(risk.note)}
        </div>
      )}

      <Panel eyebrow="Engine" title={risk.metrics?.day ? `Tag ${String(risk.metrics.day)}` : 'Tageskennzahlen'} right={risk.metrics?.as_of ? <span className="text-[12px] text-mute">Stand {formatBerlin(risk.metrics.as_of, 'short')}</span> : undefined}>
        {risk.metrics ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {metrics.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-separator p-4">
                <div className="text-[12px] font-medium text-mute">{label}</div>
                <div className="num mt-1.5 text-[18px]">{value == null || value === '' ? '—' : String(value)}</div>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="Noch keine Engine-Kennzahlen" hint="Die Kennzahlen erscheinen, sobald die Risk-Engine einen Tagessatz schreibt." />
        )}
      </Panel>
    </div>
  )
}
