/** Anmeldung über einen Benutzernamen. Die Auth-Adresse bleibt eine E-Mail. */

export const AUTH_DOMAIN = "provisionsdesk.app";

export function normalizeUsername(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function usernameError(value) {
  const name = normalizeUsername(value);
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(name)) {
    return "Der Benutzername braucht 3 bis 24 Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich oder Bindestrich.";
  }
  return "";
}

/** Benutzername wird zur internen Adresse. Eine echte E-Mail bleibt unverändert, damit bestehende Konten sich weiter anmelden. */
export function loginEmail(value) {
  const raw = String(value ?? "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.includes("@")) return raw;
  return `${raw}@${AUTH_DOMAIN}`;
}

export function usernameFromEmail(email) {
  const raw = String(email ?? "").trim().toLowerCase();
  const suffix = `@${AUTH_DOMAIN}`;
  if (raw.endsWith(suffix)) return raw.slice(0, -suffix.length);
  return raw;
}

/**
 * Passwort vergessen. Heute nur der Hinweis.
 * Später kann diese Funktion einen E-Mail-Versand zurückgeben, ohne den Aufrufer zu ändern.
 */
export const ONLINE_WINDOW_MS = 3 * 60 * 1000;

function berlinDay(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function isOnlineNow(lastSeen, now = Date.now()) {
  if (!lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  if (!Number.isFinite(seen)) return false;
  const age = now - seen;
  return age >= 0 && age < ONLINE_WINDOW_MS;
}

export function isActiveToday(lastSeen, lastSignIn, now = Date.now()) {
  const today = berlinDay(now);
  if (!today) return false;
  return berlinDay(lastSeen) === today || berlinDay(lastSignIn) === today;
}

export function passwordHelp() {
  return {
    title: "Passwort vergessen?",
    message: "Bitte wende dich an Raheem Kosoko, er setzt dein Passwort zurück.",
  };
}
