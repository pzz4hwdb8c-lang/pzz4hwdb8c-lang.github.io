import { ModeBadge, Panel } from '../components/ui'
import { eur, formatBerlin, pct, plain, signedPct } from '../lib/format'
import { capitalNote, primaryAccount, type AccountView, type RiskView } from '../lib/model'

export function Info({ account, risk }: { account: AccountView; risk: RiskView }) {
  return (
    <div className="page-enter space-y-6">
      <section className="max-w-3xl">
        <div className="text-[11px] tracking-[0.16em] text-gold-2 uppercase">Dokumentation</div>
        <h2 className="font-display mt-2 text-[42px] leading-none tracking-normal">Das Desk</h2>
        <p className="mt-3 text-[15px] leading-relaxed text-mute">
          Apollon ist das private Handelsdesk: eine ruhige Oberfläche für Konto, Märkte, Nachrichten, Risiko und die Arbeit von Platon und Aristoteles. Alle Zahlen stammen aus dem angebundenen Datenbestand. Nichts auf diesem Schirm ist geschätzt.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel eyebrow="Architektur" title="Aufbau" delay={40}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Die Anwendung ist eine einzelne statische Seite. Nach der Anmeldung liest sie Kontostände, Positionen, Trades, Indikatoren, Analysen, Nachrichten, Risiko, Märkte, Kerzen, Aktivität und die Abteilungsablage. Änderungen kommen per Realtime, zusätzlich alle zwei Minuten als vollständiger Abgleich.
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink/80">
            Der Zugang ist persönlich. Die Rolle steht in den Anmeldedaten: Inhaber sehen und schreiben in beiden Abteilungen, Mitglieder nur in der eigenen.
          </p>
        </Panel>
        <Panel eyebrow="Platon" title="Leitung" delay={80}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Platon führt das Desk. Er prüft die technische Vorlage, die Nachrichtenlage und die Engine-Limits, gibt frei oder lehnt ab, hält Pläne fest und schreibt die Lehre nach jedem Trade. X-Meldungen laufen über ihn, bevor sie eine Entscheidung tragen.
          </p>
        </Panel>
        <Panel eyebrow="Aristoteles" title="Technik" delay={120}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Aristoteles liest die Charts. Er liefert Setups, Scans, Ranglisten und Vorschläge auf M15, H1 und H4, mit EMA, RSI und Trend. Marktimpulse aus X gehören in dieselbe Ablage, damit die technische Sicht und die Nachrichtenlage zusammenbleiben.
          </p>
        </Panel>
      </div>

      <Panel eyebrow="Nachrichten" title="X-Beobachtung">
        <p className="text-[13.5px] leading-relaxed text-ink/80">
          Platon und Aristoteles beobachten X fortlaufend auf Forex, Gold und Makro. Importierte Meldungen und eigene Einträge der Art News, Event oder Warnung liegen gemeinsam im News Hub. Jede Karte zeigt Zeit in Berlin, Quelle, Paar und, wo vorhanden, den Originalverweis. Ein Filter trennt X, Platon, Aristoteles und weitere Quellen.
        </p>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          eyebrow="Sicherheit"
          title={risk.mode.toUpperCase() === 'DEMO' ? 'Demo-Konto' : 'Live-Konto'}
          right={<ModeBadge mode={risk.mode} account={primaryAccount(risk.accounts)} />}
        >
          <dl className="divide-y divide-white/7 text-[13.5px]">
            {[
              ['Konto', `#${risk.accounts.join(', #')}`],
              ['Modus', risk.mode],
              ['Startkapital', eur(risk.baseEquity)],
              ['Zielkapital', eur(risk.targetEquity)],
              ['Mindestlot', `${plain(risk.minLot, 2)} Lot`],
              ['Equity', account.equity == null ? '—' : eur(account.equity)],
              ['Gesamt-P&L', eur(account.totalPnl, 2, true)],
              ['Rendite', signedPct(account.returnPct)],
              ['Live-Handel', risk.liveUnlocked ? 'freigeschaltet' : 'gesperrt'],
              ['Kill-Switch', risk.killSwitch ? 'aktiv' : 'inaktiv'],
              ['Letzter Übertrag', account.checkedAt ? formatBerlin(account.checkedAt, 'full') : '—'],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-mute">{label}</dt>
                <dd className="num text-right text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-[13px] leading-relaxed text-mute">{capitalNote(risk)}</p>
          <p className="mt-2 text-[13px] leading-relaxed text-mute">
            {risk.liveUnlocked
              ? 'Die Engine darf Orders senden. Der Kill-Switch stoppt neues Risiko unabhängig von einer einzelnen Freigabe.'
              : 'Dieses Desk zeigt das Konto, sendet aber selbst keine Orders, solange die Engine gesperrt ist. Der Kill-Switch stoppt neues Risiko unabhängig von einer einzelnen Freigabe.'}
          </p>
        </Panel>
        <Panel eyebrow="Regeln" title="Grenzen">
          <dl className="divide-y divide-white/7 text-[13.5px]">
            {[
              ['Konto', `#${primaryAccount(risk.accounts)}`],
              ['Startkapital', eur(risk.baseEquity)],
              ['Mindestlot', `${plain(risk.minLot, 2)} Lot`],
              ['Gesamtrisiko', `max. ${pct(risk.totalMax, 0)}`],
              ['Je Trade', `max. ${pct(risk.perTradeMax, 0)}`],
              ['AUD je Richtung', `max. ${pct(risk.audMax, 0)}`],
              ['Tagesverlust', pct(risk.dailyLoss, 0)],
              ['Offene Trades', `max. ${risk.maxOpen}`],
              ['CRV', `mindestens 1:${plain(risk.crvMin, 0)}`],
              ['Stop-Loss', 'Pflicht bei kleinem Kapital'],
              ['Kette', risk.approvalChain],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="shrink-0 text-mute">{label}</dt>
                <dd className="num text-right text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <Panel eyebrow="Herkunft" title="Datenquellen">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-ink/80">
          <li>Konto, Positionen und Sync-Zeit kommen aus dem Terminal-Übertrag, nicht aus einem direkten Broker-Stream.</li>
          <li>Kurse und M15-Kerzen sind verzögert (Yahoo Finance) und entsprechend gekennzeichnet.</li>
          <li>Indikatoren, Analysen, Risiko und die Analyse-Kette schreibt die Engine in den gemeinsamen Bestand.</li>
          <li>Nachrichten entstehen aus der X-Beobachtung und aus Einträgen von Platon und Aristoteles.</li>
          <li>Zeiten auf dem Desk sind Europe/Berlin.</li>
        </ul>
      </Panel>

      <Panel eyebrow="Vision & Ausblick" title="Was als Nächstes kommt">
        <p className="text-[13.5px] leading-relaxed text-ink/80">
          Das Desk bleibt ein geschlossener Raum für das Konto #{primaryAccount(risk.accounts)}. Vorgesehen ist eine echte Mehrbenutzer-Registrierung: eigene Zugänge, klare Rollen und getrennte Schreibrechte, ohne dass sich die Inhaber-Sitzung teilen muss.
        </p>
        <p className="mt-3 text-[13.5px] leading-relaxed text-ink/80">
          Weitere Broker-Konten bleiben hinter denselben Limits, demselben Kill-Switch und derselben Freigabekette. Startkapital {eur(risk.baseEquity)}, Ziel {eur(risk.targetEquity)}, Mindestgröße {plain(risk.minLot, 2)} Lot: auf diesem Kapital zählt die Stop-Loss-Disziplin vor jedem neuen Trade.
        </p>
      </Panel>
    </div>
  )
}
