import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const DOMAIN = "provisionsdesk.app";
const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (request.method !== "POST") return json({ error: "Methode nicht erlaubt." }, 405);

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const header = request.headers.get("Authorization") ?? "";
  if (!url || !anon || !service || !header) return json({ error: "Nicht angemeldet." }, 401);

  const userClient = createClient(url, anon, {
    global: { headers: { Authorization: header } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Nicht angemeldet." }, 401);

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: caller, error: callerError } = await admin
    .from("profiles")
    .select("is_admin")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (callerError || caller?.is_admin !== true) return json({ error: "Kein Zugriff." }, 403);

  const body = await request.json().catch(() => null);
  const action = body?.action;
  try {
    if (action === "list") return json({ accounts: await accounts(admin) });
    if (action === "create") return json(await createAccount(admin, body));
    if (action === "reset") return json(await resetPassword(admin, userData.user.id, body?.userId));
    if (action === "lock") return json(await setLock(admin, userData.user.id, body?.userId, body?.locked === true));
    if (action === "delete") return json(await removeAccount(admin, userData.user.id, body?.userId));
    return json({ error: "Unbekannte Aktion." }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Das hat nicht geklappt." }, 400);
  }
});

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: HEADERS });
}

function usernameError(value) {
  const name = String(value ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(name)) {
    return "Der Benutzername braucht 3 bis 24 Zeichen: Buchstaben, Ziffern, Punkt, Unterstrich oder Bindestrich.";
  }
  return "";
}

function password() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = new Uint8Array(14);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

function cleanName(value) {
  return String(value ?? "").trim().slice(0, 40);
}

async function accounts(admin) {
  const users = [];
  for (let page = 1; page <= 10; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("Die Zugänge konnten nicht geladen werden.");
    users.push(...(data.users ?? []));
    if ((data.users ?? []).length < 200) break;
  }
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, username, vorname, nachname, is_admin, must_change_password, onboarded, selected_groups, last_seen_at");
  if (error) throw new Error("Die Zugänge konnten nicht geladen werden.");
  const { data: issued, error: issuedError } = await admin.from("issued_passwords").select("user_id, password");
  if (issuedError) throw new Error("Die Zugänge konnten nicht geladen werden.");
  const byId = new Map((profiles ?? []).map((row) => [row.id, row]));
  const secrets = new Map((issued ?? []).map((row) => [row.user_id, row.password]));
  const now = Date.now();
  return users.map((user) => {
    const profile = byId.get(user.id) ?? {};
    const email = String(user.email ?? "").toLowerCase();
    const username = profile.username || (email.endsWith(`@${DOMAIN}`) ? email.slice(0, -(DOMAIN.length + 1)) : email);
    const banned = user.banned_until ? new Date(user.banned_until).getTime() > now : false;
    const mustChange = profile.must_change_password === true;
    return {
      id: user.id,
      username,
      vorname: profile.vorname ?? "",
      nachname: profile.nachname ?? "",
      isAdmin: profile.is_admin === true,
      locked: banned,
      mustChangePassword: mustChange,
      onboarded: profile.onboarded === true,
      campaigns: Array.isArray(profile.selected_groups) ? profile.selected_groups : [],
      createdAt: user.created_at ?? null,
      lastSignInAt: user.last_sign_in_at ?? null,
      lastSeenAt: profile.last_seen_at ?? null,
      online: seenRecently(profile.last_seen_at, now),
      activeToday: activeOnBerlinDay(profile.last_seen_at, user.last_sign_in_at, now),
      startPassword: mustChange ? secrets.get(user.id) ?? null : null,
    };
  });
}

function seenRecently(lastSeen, now) {
  if (!lastSeen) return false;
  const seen = new Date(lastSeen).getTime();
  if (!Number.isFinite(seen)) return false;
  const age = now - seen;
  return age >= 0 && age < 3 * 60 * 1000;
}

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

function activeOnBerlinDay(lastSeen, lastSignIn, now) {
  const today = berlinDay(now);
  if (!today) return false;
  return berlinDay(lastSeen) === today || berlinDay(lastSignIn) === today;
}

async function createAccount(admin, body) {
  const problem = usernameError(body?.username);
  if (problem) throw new Error(problem);
  const vorname = cleanName(body?.vorname);
  const nachname = cleanName(body?.nachname);
  if (!vorname || !nachname) throw new Error("Vorname und Nachname werden gebraucht.");
  const username = String(body.username).trim().toLowerCase();
  const start = password();
  const { data, error } = await admin.auth.admin.createUser({
    email: `${username}@${DOMAIN}`,
    password: start,
    email_confirm: true,
  });
  if (error || !data.user) {
    const text = (error?.message || "").toLowerCase();
    if (text.includes("already") || text.includes("registered") || text.includes("exists")) {
      throw new Error("Dieser Benutzername ist vergeben.");
    }
    throw new Error("Der Zugang konnte nicht angelegt werden.");
  }
  const { error: profileError } = await admin.from("profiles").upsert({
    id: data.user.id,
    username,
    vorname,
    nachname,
    display_name: `${vorname} ${nachname}`,
    must_change_password: true,
    onboarded: false,
  });
  if (profileError) throw new Error("Der Zugang ist angelegt, das Profil aber nicht.");
  const { error: secretError } = await admin.from("issued_passwords").upsert({ user_id: data.user.id, password: start });
  if (secretError) throw new Error("Das Startpasswort konnte nicht hinterlegt werden.");
  return { account: { id: data.user.id, username, vorname, nachname }, password: start };
}

async function resetPassword(admin, callerId, userId) {
  if (!userId || userId === callerId) throw new Error("Das eigene Passwort setzt du im Profil.");
  const start = password();
  const { error } = await admin.auth.admin.updateUserById(userId, { password: start });
  if (error) throw new Error("Das Passwort konnte nicht gesetzt werden.");
  await admin.from("profiles").update({ must_change_password: true }).eq("id", userId);
  const { error: secretError } = await admin.from("issued_passwords").upsert({ user_id: userId, password: start });
  if (secretError) throw new Error("Das neue Passwort konnte nicht hinterlegt werden.");
  return { userId, password: start };
}

async function setLock(admin, callerId, userId, locked) {
  if (!userId || userId === callerId) throw new Error("Der eigene Zugang bleibt offen.");
  const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: locked ? "876000h" : "none" });
  if (error) throw new Error(locked ? "Der Zugang konnte nicht gesperrt werden." : "Der Zugang konnte nicht geöffnet werden.");
  return { userId, locked };
}

async function removeAccount(admin, callerId, userId) {
  if (!userId || userId === callerId) throw new Error("Der eigene Zugang bleibt.");
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) throw new Error("Der Zugang konnte nicht gelöscht werden.");
  return { userId, deleted: true };
}
