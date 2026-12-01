# Provisionsdesk

Statische Oberfläche für die Provision im Telefonvertrieb. Zugänge legt der Admin an. Jede Person sieht nur die eigenen Monate. Gerechnet wird im Browser, gespeichert wird in Supabase.

Die Seite liegt unter `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/`.

## Einrichten

1. Supabase-Projekt anlegen.
2. Im SQL-Editor den Inhalt von `supabase/schema.sql` ausführen. Das Skript legt Tabellen, RLS, `updated_at` und das Profil beim Registrieren an.
3. Authentication → Providers → E-Mail aktivieren. „Allow new users to sign up“ aus. Konten entstehen nur im Dashboard oder über die Funktion `admin-access`.
4. Authentication → Users → Add user: E-Mail `raheem@provisionsdesk.app`, eigenes Passwort, Auto Confirm an. Danach die Migration `supabase/migrations/20261201160000_admin_access.sql` ausführen. Sie setzt genau diese Adresse als Admin. Eine andere bestehende E-Mail bleibt beim Login gültig, wenn sie mit `@` eingegeben wird; Admin wird sie erst durch dieselbe `update`-Zeile mit der eigenen Adresse.
5. Edge Function `admin-access` deployen. `SUPABASE_SERVICE_ROLE_KEY` bleibt das Function-Secret, nie in `config.js`.
6. Authentication → URL Configuration:
   - Site URL: `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/`
   - Redirect URLs: `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/` und `https://pzz4hwdb8c-lang.github.io/provisionsdesk-app/**`
7. Unter Project Settings → API die Project URL und den anon public key in `config.js` eintragen.

Angemeldet wird mit Benutzername und Passwort. Der Name wird intern zu `name@provisionsdesk.app`. „Passwort vergessen?“ zeigt den Hinweis, sich an Raheem Kosoko zu wenden. Ein neues Startpasswort setzt der Admin; beim ersten Login wählt die Person ein eigenes.

## Bedienung

Übersicht, Verträge, Stunden, Provision, Regelwerk, Profil. Der Monat bleibt archiviert. Eingaben gehen ohne Speichern-Knopf weg: zuerst auf das Gerät, dann nach Supabase. Der Status heißt „Gespeichert“, „Speichert…“ oder „Offline – wird nachgeholt“.

Ohne ausgefüllte `config.js` gibt es „Lokal ansehen“. Das bleibt auf diesem Gerät und ist keine Anmeldung.

## Regeln

Kampagnenauswahl für ein schon laufendes Projekt: `supabase/migrations/20261201103000_campaigns.sql` im SQL-Editor ausführen.

Zugänge: `supabase/migrations/20261201160000_admin_access.sql` und `supabase/migrations/20261201170000_presence_and_start_passwords.sql`, danach die Function `supabase/functions/admin-access`. Die Oberfläche braucht nur GitHub Pages und Supabase.

Die ausformulierten Regeln stehen in der App unter Regelwerk. Die Staffeln je Gruppe stehen an einer Stelle: `GROUP_RULES` in `js/calc.js`.

Kurz: Bestand zahlt ab JB 9 (5 / 15 / 20 €), Zahn Kalt ab JB 9 (10 / 15 / 20 €), Sterbe Kalt ab JB 10 (10 / 15 / 20 €). Aktuelle Provision zählt nur Gruppen mit Freigabe. „Offen“ steht nur bei verfehlter Nettos-Quote oder unter der ersten Stufe der Gruppe.

## Tests

```bash
cd provisionsdesk-app
npm test
```

Node reicht, es gibt keine Abhängigkeiten.
