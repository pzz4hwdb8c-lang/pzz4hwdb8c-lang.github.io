import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loginEmail, passwordHelp, usernameError, usernameFromEmail } from "../js/access.js";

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
  assert.equal(source.includes("SUPABASE_SERVICE_ROLE_KEY"), true);
});
