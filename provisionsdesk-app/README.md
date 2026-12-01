# Provisionsdesk

Statische Oberfläche für die Provision im Telefonvertrieb. Jede Person legt sich selbst ein Konto an und sieht nur die eigenen Monate. Gerechnet wird im Browser, gespeichert wird in Supabase.

Die Seite liegt unter `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/`.

## Einrichten

1. Supabase-Projekt anlegen.
2. Im SQL-Editor den Inhalt von `supabase/schema.sql` ausführen. Das Skript legt Tabellen, RLS, `updated_at` und das Profil beim Registrieren an.
3. Authentication → Providers → E-Mail aktivieren.
4. Authentication → URL Configuration:
   - Site URL: `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/`
   - Redirect URLs: `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/` und `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/**`
5. „Confirm email“ anlassen. Den Bestätigungslink im selben Browser öffnen. Für einen lokalen Test die eigene Adresse zusätzlich eintragen, zum Beispiel `http://127.0.0.1:4173/provisionsdesk-app/`.
6. Unter Project Settings → API die Project URL und den anon public key in `config.js` eintragen. Den `service_role`-Schlüssel nicht ins Frontend legen. Der anon-Schlüssel ist öffentlich; die Zeilen schützt RLS.
7. Authentication → Passwort zurücksetzen nutzt dieselbe Redirect-URL.

Danach denselben Link teilen. Registrieren, anmelden, abmelden und Passwort zurücksetzen laufen über diese Seite.

## Bedienung

Übersicht, Verträge, Stunden, Provision, Regelwerk, Profil. Der Monat bleibt archiviert. Eingaben gehen ohne Speichern-Knopf weg: zuerst auf das Gerät, dann nach Supabase. Der Status heißt „Gespeichert“, „Speichert…“ oder „Offline – wird nachgeholt“.

Ohne ausgefüllte `config.js` gibt es „Lokal ansehen“. Das bleibt auf diesem Gerät und ist keine Anmeldung.

## Regeln

Kampagnenauswahl für ein schon laufendes Projekt: `supabase/migrations/20261201103000_campaigns.sql` im SQL-Editor ausführen.

Die ausformulierten Regeln stehen in der App unter Regelwerk. Die Staffeln je Gruppe stehen an einer Stelle: `GROUP_RULES` in `js/calc.js`.

Kurz: Bestand zahlt ab JB 9 (5 / 15 / 20 €), Zahn Kalt ab JB 9 (10 / 15 / 20 €), Sterbe Kalt ab JB 10 (10 / 15 / 20 €). Aktuelle Provision zählt nur Gruppen mit Freigabe. „Offen“ steht nur bei verfehlter Nettos-Quote oder unter der ersten Stufe der Gruppe.

## Tests

```bash
cd provisionsdesk-app
npm test
```

Node reicht, es gibt keine Abhängigkeiten.
