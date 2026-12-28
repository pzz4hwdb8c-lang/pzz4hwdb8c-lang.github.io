import { Disclosure, Empty, ModeBadge, Panel, RichText } from '../components/ui'
import { eur, formatBerlin, pct, plain, signedPct } from '../lib/format'
import { capitalNote, docBody, primaryAccount, type AccountView, type DeskData, type RiskView } from '../lib/model'

export function Info({ account, risk, data }: { account: AccountView; risk: RiskView; data: DeskData }) {
  return (
    <div className="page-enter space-y-6">
      <section className="max-w-3xl">
        <div className="text-[13px] font-medium text-gold">Dokumentation</div>
        <h2 className="large-title mt-1 text-[32px] leading-none">Das Desk</h2>
        <p className="mt-3 text-[17px] leading-relaxed text-mute">
          Apollon ist das private Handelsdesk und zugleich die Stimme darauf: Konto, Märkte, Nachrichten und Risiko liegen in einer Oberfläche. Apollon berichtet den aktuellen Stand und beantwortet Fragen dazu. Alle Zahlen stammen aus dem angebundenen Datenbestand. Nichts auf diesem Schirm ist geschätzt.
        </p>
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel eyebrow="Architektur" title="Aufbau" delay={40}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Die Anwendung ist eine einzelne statische Seite. Nach der Anmeldung liest sie Kontostände, Positionen, Trades, Indikatoren, Analysen, Nachrichten, Risiko, Märkte, Kerzen, Aktivität und die Desk-Ablage. Änderungen kommen per Realtime, zusätzlich alle zwei Minuten als vollständiger Abgleich.
          </p>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ink/80">
            Der Zugang ist persönlich. Die Rolle steht in den Anmeldedaten: Inhaber und berechtigte Mitglieder sehen denselben Live-Stand.
          </p>
        </Panel>
        <Panel eyebrow="Apollon" title="Stimme des Desks" delay={80}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Apollon bleibt auf jeder Seite erreichbar. Der Assistent fasst Equity, Zielpfad, Margin, offene Positionen, Engine-Status, Forex-Session und die letzte News zusammen und antwortet auf Fragen in natürlichem Deutsch.
          </p>
        </Panel>
        <Panel eyebrow="Ablauf" title="Vom Setup zur Order" delay={120}>
          <p className="text-[13.5px] leading-relaxed text-ink/80">
            Technische Setups, die Nachrichtenlage und die Engine-Limits laufen in einer Kette. Freigaben, Ablehnungen und Lehren bleiben im Desk-Bestand. Die Märkte zeigen Charts und Scans, das Risiko die Limits.
          </p>
        </Panel>
      </div>

      <Panel eyebrow="Nachrichten" title="X-Beobachtung">
        <p className="text-[13.5px] leading-relaxed text-ink/80">
          X wird fortlaufend auf Forex, Gold und Makro beobachtet. Importierte Meldungen und Desk-Einträge der Art News, Event oder Warnung liegen gemeinsam im News Hub. Jede Karte zeigt Zeit in Berlin, Quelle, Paar und, wo vorhanden, den Originalverweis.
        </p>
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          eyebrow="Sicherheit"
          title={risk.mode.toUpperCase() === 'DEMO' ? 'Demo-Konto' : 'Live-Konto'}
          right={<ModeBadge mode={risk.mode} account={primaryAccount(risk.accounts)} />}
        >
          <dl className="divide-y divide-separator text-[13.5px]">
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
          <dl className="divide-y divide-separator text-[13.5px]">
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

      <Panel eyebrow="Ablage" title="Dokumente">
        {data.docs.length === 0 ? (
          <Empty title="Keine Dokumente" hint="Abgelegte Notizen erscheinen hier, sobald sie im Desk liegen." />
        ) : (
          data.docs.map((doc) => (
            <Disclosure key={String(doc.doc_key || doc.id || doc.title)} title={String(doc.title || doc.doc_key || 'Dokument')} right={<span className="num text-[11px]">{formatBerlin(doc.updated_at, 'short')}</span>}>
              <RichText text={docBody(doc)} />
            </Disclosure>
          ))
        )}
      </Panel>

      <Panel eyebrow="Herkunft" title="Datenquellen">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-ink/80">
          <li>Konto, Positionen und Sync-Zeit kommen aus dem Terminal-Übertrag, nicht aus einem direkten Broker-Stream.</li>
          <li>Kurse und M15-Kerzen sind verzögert (Yahoo Finance) und entsprechend gekennzeichnet.</li>
          <li>Indikatoren, Analysen, Risiko und die Analyse-Kette schreibt die Engine in den gemeinsamen Bestand.</li>
          <li>Nachrichten entstehen aus der X-Beobachtung und aus Desk-Einträgen.</li>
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
