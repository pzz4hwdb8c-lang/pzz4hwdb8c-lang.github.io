import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { isActiveToday, isOnlineNow, loginEmail, passwordHelp, usernameError, usernameFromEmail } from "../js/access.js";

test("Benutzername wird auf die interne Adresse abgebildet", () => {
  assert.equal(loginEmail("  Raheem.Kosoko "), "raheem.kosoko@provisionsdesk.app");
  assert.equal(loginEmail("raheem@example.com"), "raheem@example.com");
  assert.equal(usernameFromEmail("raheem.kosoko@provisionsdesk.app"), "raheem.kosoko");
  assert.equal(usernameError("ab"), "Der Benutzername braucht 3 bis 24 Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich oder Bindestrich.");
  assert.equal(usernameError("raheem"), "");
  assert.equal(usernameError("raheem@provisionsdesk.app"), "Der Benutzername braucht 3 bis 24 Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich oder Bindestrich.");
});

test("Passwort vergessen ist ein austauschbarer Hinweis ohne E-Mail", () => {
  const help = passwordHelp();
  assert.equal(help.message, "Bitte wende dich an Raheem Kosoko, er setzt dein Passwort zurück.");
  assert.equal(help.title, "Passwort vergessen?");
});

test("die Admin-Funktion liest keine Vertragsdaten und prüft is_admin", () => {
  const source = readFileSync(new URL("../supabase/functions/admin-access/index.ts", import.meta.url), "utf8");
  assert.equal(source.includes("contracts"), false);
  assert.equal(source.includes("daily_entries"), false);
  assert.equal(source.includes("sick_hours"), false);
  assert.equal(source.includes("is_admin"), true);
  assert.equal(source.includes("issued_passwords"), true);
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), true);
});

test("online ist unter drei Minuten, heute gilt die Berliner Tagesgrenze", () => {
  const now = Date.parse("2026-12-01T15:00:00Z");
  assert.equal(isOnlineNow("2026-12-01T14:58:00Z", now), true);
  assert.equal(isOnlineNow("2026-12-01T14:56:00Z", now), false);
  assert.equal(isOnlineNow(null, now), false);
  assert.equal(isActiveToday("2026-12-01T00:30:00Z", null, now), true);
  assert.equal(isActiveToday("2026-11-30T21:30:00Z", null, now), false);
  assert.equal(isActiveToday(null, "2026-12-01T08:00:00Z", now), true);
});
