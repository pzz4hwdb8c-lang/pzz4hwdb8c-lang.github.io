import { loginEmail, passwordHelp, usernameError } from "./access.js";
import { CAMPAIGN_ORDER, orderGroups, readCampaigns } from "./campaigns.js";
import { jbGauge, provisionBars, provisionDonut, quotaBars, weekBars } from "./charts.js";
import { animateNode, closeLayer, drawStrokes, growMarks, openLayer, playCounts } from "./motion.js";
import {
  DEFAULT_PROFILE,
  GROUP_RULES,
  calculateMonth,
  daysInMonth,
  defaultKampagne,
  isoDate,
  monthKey,
  normalizeContract,
  normalizeProfile,
  provisionDelta,
  round2,
} from "./calc.js";
import {
  berlinParts,
  dayLabel,
  esc,
  formatEuro,
  formatHours,
  formatJb,
  formatNum,
  formatSignedEuro,
  monthLabel,
  parseDeNumber,
} from "./format.js";
import { SyncEngine, loadJson, mergeProfile, mergeRows, saveJson, snapshotKey } from "./persist.js";
import { createMemoryRepo, createSupabaseRepo } from "./repo.js";

const SUPABASE_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm";

const state = {
  mode: "auth",
  demo: false,
  recovery: false,
  userId: null,
  email: "",
  profile: applyProfile(DEFAULT_PROFILE),
  draft: null,
  draftError: "",
  year: berlinParts().year,
  month: berlinParts().month,
  contracts: [],
  daily: [],
  sick: [],
  view: "uebersicht",
  engine: null,
  repo: null,
  supabase: null,
  undo: null,
  pullToken: 0,
  bootedFor: null,
};

let uiBound = false;
let retryTimer = 0;
let revision = 0;

export function isConfigured(config) {
  const url = config?.SUPABASE_URL || "";
  const key = config?.SUPABASE_ANON_KEY || "";
  return url.startsWith("https://") && !url.includes("YOUR_PROJECT") && key.length > 20 && !key.includes("YOUR_ANON");
}

export function appBaseUrl() {
  const url = new URL(window.location.href);
  url.hash = "";
  url.search = "";
  url.pathname = url.pathname.replace(/index\.html$/, "");
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url.href;
}

export async function start() {
  bindAuth();
  const config = window.PROVISIONSDESK_CONFIG || {};
  if (!isConfigured(config)) {
    document.getElementById("config-hint").hidden = false;
    document.querySelectorAll("[data-auth-field]").forEach((field) => {
      field.disabled = true;
    });
  } else {
    try {
      await connect(config);
    } catch {
      showAuthError("Supabase konnte nicht geladen werden.");
    }
  }
  if (!retryTimer) {
    retryTimer = window.setInterval(() => {
      if (state.engine?.outbox.length) state.engine.flush();
    }, 20000);
  }
}

function bindAuth() {
  document.getElementById("auth").addEventListener("click", (event) => {
    const panel = event.target.closest("[data-panel]");
    if (panel) showPanel(panel.dataset.panel);
  });
  document.getElementById("form-login").addEventListener("submit", onLogin);
  document.getElementById("forgot-link").addEventListener("click", onPasswordHelp);
  document.getElementById("form-recovery").addEventListener("submit", onRecovery);
  document.getElementById("demo-btn").addEventListener("click", () => openDesk({ demo: true }));
}

function showPanel(name) {
  for (const form of document.querySelectorAll("[data-auth-panel]")) form.hidden = form.dataset.authPanel !== name;
  clearAuthMessages();
}

function clearAuthMessages() {
  const info = document.getElementById("auth-info");
  const error = document.getElementById("auth-error");
  info.hidden = true;
  error.hidden = true;
}

function showAuthError(text) {
  const error = document.getElementById("auth-error");
  error.textContent = text;
  error.hidden = false;
}

function showAuthInfo(text) {
  const info = document.getElementById("auth-info");
  info.textContent = text;
  info.hidden = false;
}

function showAuth() {
  state.mode = "auth";
  document.getElementById("app").hidden = true;
  document.getElementById("auth").hidden = false;
  if (!state.recovery) showPanel("login");
}

async function connect(config) {
  const { createClient } = await import(SUPABASE_CDN);
  state.supabase = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "pkce" },
  });
  const params = new URLSearchParams(location.search);
  const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
  state.recovery = params.get("type") === "recovery" || hash.get("type") === "recovery";
  const tokenHash = params.get("token_hash");
  const type = params.get("type");
  if (tokenHash && type) {
    const { error } = await state.supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (error) showAuthError(authMessage(error));
    params.delete("token_hash");
    params.delete("type");
    const query = params.toString();
    history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}`);
  }
  state.supabase.auth.onAuthStateChange((event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      state.recovery = true;
      document.getElementById("auth").hidden = false;
      document.getElementById("app").hidden = true;
      showPanel("recovery");
      return;
    }
    if (event === "SIGNED_OUT") {
      showAuth();
      return;
    }
    if (session?.user && !state.recovery) enterUser(session);
  });
  if (state.recovery) {
    showPanel("recovery");
    return;
  }
  const { data } = await state.supabase.auth.getSession();
  if (data.session) await enterUser(data.session);
}

async function onLogin(event) {
  event.preventDefault();
  clearAuthMessages();
  const form = event.currentTarget;
  const email = loginEmail(form.username.value);
  if (!email) {
    showAuthError("Bitte den Benutzernamen eintragen.");
    return;
  }
  const { error } = await state.supabase.auth.signInWithPassword({
    email,
    password: form.password.value,
  });
  if (error) showAuthError(authMessage(error));
}

function onPasswordHelp() {
  clearAuthMessages();
  const help = passwordHelp();
  showAuthInfo(help.message);
}

async function onRecovery(event) {
  event.preventDefault();
  clearAuthMessages();
  const { error } = await state.supabase.auth.updateUser({ password: event.currentTarget.password.value });
  if (error) {
    showAuthError(authMessage(error));
    return;
  }
  state.recovery = false;
  const { data } = await state.supabase.auth.getSession();
  if (data.session) await enterUser(data.session);
}

function authMessage(error) {
  const text = (error?.message || "").toLowerCase();
  if (text.includes("invalid login") || text.includes("invalid credentials")) return "Benutzername oder Passwort ist falsch.";
  if (text.includes("already")) return "Für diese E-Mail gibt es schon ein Konto.";
  if (text.includes("not confirmed") || text.includes("email not confirmed")) return "Bitte bestätigen Sie zuerst den Link in der E-Mail.";
  if (text.includes("password")) return "Das Passwort muss mindestens 8 Zeichen haben.";
  if (text.includes("rate") || text.includes("too many")) return "Zu viele Versuche. Bitte kurz warten.";
  if (text.includes("fetch") || text.includes("network") || text.includes("failed")) return "Keine Verbindung zu Supabase.";
  return "Das hat nicht geklappt. Bitte erneut versuchen.";
}

async function enterUser(session) {
  if (state.bootedFor === session.user.id && state.mode === "app" && !state.demo) return;
  state.bootedFor = session.user.id;
  state.demo = false;
  state.userId = session.user.id;
  state.email = session.user.email || "";
  state.repo = createSupabaseRepo(state.supabase);
  await openDesk({ demo: false });
}

async function openDesk({ demo }) {
  state.demo = demo;
  if (demo) {
    state.userId = "demo";
    state.email = "";
    state.repo = createMemoryRepo(localStorage, "provisionsdesk.demo.db.v1");
    state.bootedFor = "demo";
  }
  const today = berlinParts();
  state.year = today.year;
  state.month = today.month;
  const snap = readSnapshot();
  state.profile = applyProfile({ id: state.userId, ...(snap?.profile || {}) });
  state.view = "uebersicht";
  applyMonth(snap?.months?.[monthKey(state.year, state.month)]);
  state.engine = new SyncEngine({
    userId: state.userId,
    storage: localStorage,
    repo: state.repo,
    debounceMs: 300,
    onStatus: paintStatus,
  });
  state.mode = "app";
  document.getElementById("auth").hidden = true;
  document.getElementById("app").hidden = false;
  document.getElementById("mode-badge").hidden = !demo;
  bindAppOnce();
  document.getElementById("view").innerHTML = `<div class="skel-stack"><div class="skeleton"></div><div class="skeleton short"></div><div class="skeleton"></div></div>`;
  state.engine.emit();
  if (!state.netBound) {
    state.netBound = true;
    window.addEventListener("online", () => state.engine?.flush());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") state.engine?.flush();
    });
  }
  await pullRemote();
  if (!demo) startPresence();
}

function bindAppOnce() {
  if (uiBound) return;
  uiBound = true;
  document.body.addEventListener("click", (event) => {
    const view = event.target.closest("[data-view]");
    if (view && state.mode === "app") {
      state.view = view.dataset.view;
      document.getElementById("more").hidden = true;
      document.getElementById("more-btn").setAttribute("aria-expanded", "false");
      renderView();
      return;
    }
    if (event.target.closest("[data-month]") && state.mode === "app") {
      shiftMonth(Number(event.target.closest("[data-month]").dataset.month));
    }
  });
  document.getElementById("more-btn").addEventListener("click", () => {
    const sheet = document.getElementById("more");
    sheet.hidden = !sheet.hidden;
    document.getElementById("more-btn").setAttribute("aria-expanded", String(!sheet.hidden));
  });
  document.getElementById("logout-btn").addEventListener("click", logout);
  document.getElementById("undo-btn").addEventListener("click", undoDelete);
  const view = document.getElementById("view");
  view.addEventListener("input", onField);
  view.addEventListener("change", onField);
  view.addEventListener("focusout", onBlurFormat);
  view.addEventListener("submit", (event) => {
    if (event.target.id === "book-form") {
      event.preventDefault();
      bookContract();
    }
    if (event.target.id === "password-gate") {
      event.preventDefault();
      changeOwnPassword(event.target);
    }
    if (event.target.id === "access-form") {
      event.preventDefault();
      createAccess(event.target);
    }
  });
  const onAction = (event) => {
    const button = event.target.closest("[data-action]");
    if (!button || button.tagName === "INPUT") return;
    const action = button.dataset.action;
    const id = button.dataset.id;
    if (action === "delete") removeContract(button.closest("[data-id]").dataset.id);
    if (action === "toggle-main") toggleMain(id);
    if (action === "main-up") moveMain(id, -1);
    if (action === "main-down") moveMain(id, 1);
    if (action === "onboard-next") onboardNext();
    if (action === "onboard-back") onboardBack();
    if (action === "finish-onboarding") finishOnboarding();
    if (action === "start-tour") startTour();
    if (action === "access-reset") resetAccess(id);
    if (action === "access-lock") lockAccess(id, button.dataset.locked !== "1");
    if (action === "access-delete") deleteAccess(button, id);
    if (action === "day-edit") showDay(id);
    if (action === "day-delete") removeDay(button, id);
  };
  view.addEventListener("click", onAction);
  document.getElementById("onboard").addEventListener("click", onAction);
  document.getElementById("onboard").addEventListener("input", onField);
  document.getElementById("onboard").addEventListener("change", onField);
  document.getElementById("welcome-close").addEventListener("click", dismissWelcome);
  document.getElementById("welcome").addEventListener("click", (event) => {
    if (event.target.id === "welcome") dismissWelcome();
  });
  if (localStorage.getItem("provisionsdesk.sidebar") === "1") document.body.classList.add("is-collapsed");
  document.getElementById("collapse-btn").addEventListener("click", () => {
    document.body.classList.toggle("is-collapsed");
    localStorage.setItem("provisionsdesk.sidebar", document.body.classList.contains("is-collapsed") ? "1" : "0");
  });
  document.getElementById("tour-open").addEventListener("click", startTour);
  document.getElementById("tour-open-mobile").addEventListener("click", () => {
    document.getElementById("more").hidden = true;
    startTour();
  });
  document.getElementById("tour-next").addEventListener("click", nextTour);
  document.getElementById("tour-skip").addEventListener("click", endTour);
}

function startPresence() {
  stopPresence();
  if (state.demo || !state.supabase) return;
  const beat = () => {
    state.supabase.rpc("touch_presence").then(() => undefined, () => undefined);
  };
  beat();
  state.presenceTimer = window.setInterval(beat, 60000);
}

function stopPresence() {
  if (state.presenceTimer) window.clearInterval(state.presenceTimer);
  state.presenceTimer = null;
}

async function logout() {
  stopPresence();
  sessionStorage.removeItem(welcomeKey());
  await state.engine?.flush();
  if (state.supabase && !state.demo) await state.supabase.auth.signOut();
  state.demo = false;
  state.userId = null;
  state.bootedFor = null;
  state.justJoined = false;
  document.getElementById("welcome").hidden = true;
  showAuth();
}

function readSnapshot() {
  if (!state.userId) return null;
  return loadJson(localStorage, snapshotKey(state.userId), null);
}

function writeSnapshot() {
  const prev = readSnapshot() ?? { months: {} };
  prev.profile = state.profile;
  prev.months = prev.months || {};
  prev.months[monthKey(state.year, state.month)] = {
    contracts: state.contracts,
    daily: state.daily,
    sick: state.sick,
  };
  saveJson(localStorage, snapshotKey(state.userId), prev);
}

function markLocal() {
  revision += 1;
  writeSnapshot();
}

function applyMonth(bucket) {
  state.contracts = (bucket?.contracts || []).map((row) => normalizeContract(row));
  state.daily = (bucket?.daily || []).map(coerceDaily);
  state.sick = (bucket?.sick || []).map(coerceSick);
}

function viewState() {
  const ids = new Set(visibleIds());
  return {
    profile: state.profile,
    year: state.year,
    month: state.month,
    contracts: state.contracts.filter((row) => ids.has(row.gruppe)),
    daily: state.daily.filter((row) => ids.has(row.gruppe)),
    sick: state.sick,
  };
}


function prefix() {
  return `${monthKey(state.year, state.month)}-`;
}

function monthOutbox(outbox) {
  const start = prefix();
  return outbox.filter((entry) => {
    if (entry.table === "profiles") return false;
    const datum = String(entry.row?.datum || "").slice(0, 10);
    return datum.startsWith(start);
  });
}

async function pullRemote() {
  const token = ++state.pullToken;
  const seen = revision;
  const { year, month, userId } = state;
  try {
    let serverProfile = await state.repo.loadProfile(userId);
    if (!serverProfile) {
      serverProfile = {
        id: userId,
        display_name: "",
        vorname: "",
        nachname: "",
        stundenlohn: 13.9,
        ziel_stunden_woche: 35,
        ziel_stunden_monat: 140,
        selected_groups: [...CAMPAIGN_ORDER],
        main_groups: [],
        main_group: null,
        onboarded: false,
      };
      await state.repo.upsert("profiles", serverProfile);
    }
    if (token !== state.pullToken) return;
    const remote = await state.repo.loadMonth(userId, year, month);
    if (token !== state.pullToken) return;
    if (revision !== seen) {
      await state.engine.flush();
      if (state.pullToken === token) pullRemote();
      return;
    }
    const outbox = monthOutbox(state.engine.outbox);
    const localMonth = readSnapshot()?.months?.[monthKey(year, month)] || {};
    state.profile = applyProfile(mergeProfile(serverProfile, state.profile, state.engine.outbox) || serverProfile);
    state.profile.id = userId;
    state.contracts = mergeRows(remote.contracts, localMonth.contracts || [], outbox, (row) => `contract:${row.id}`)
      .map((row) => normalizeContract({ ...row, user_id: userId }))
      .filter((row) => String(row.datum).startsWith(prefix()));
    state.daily = mergeRows(remote.daily, localMonth.daily || [], outbox, (row) => `daily:${String(row.datum).slice(0, 10)}:${row.gruppe}`)
      .map(coerceDaily)
      .filter((row) => row.datum.startsWith(prefix()));
    state.sick = mergeRows(remote.sick, localMonth.sick || [], outbox, (row) => `sick:${String(row.datum).slice(0, 10)}`)
      .map(coerceSick)
      .filter((row) => row.datum.startsWith(prefix()));
    writeSnapshot();
    const typing = document.activeElement?.closest?.("#view") && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (!typing && state.year === year && state.month === month) renderView();
    else paintFigures();
  } catch (error) {
    if (token !== state.pullToken || !state.engine) return;
    const outbox = monthOutbox(state.engine.outbox);
    if (state.year === year && state.month === month && outbox.length) {
      state.contracts = mergeRows(state.contracts, [], outbox, (row) => `contract:${row.id}`)
        .map((row) => normalizeContract({ ...row, user_id: userId }))
        .filter((row) => String(row.datum || "").startsWith(`${monthKey(year, month)}-`));
      writeSnapshot();
      renderView();
    }
    state.engine.lastError = error;
    if (state.engine.outbox.length) {
      state.engine.phase = "offline";
      state.engine.emit();
    }
  }
  if (state.engine?.outbox.length) state.engine.flush();
}

function shiftMonth(delta) {
  writeSnapshot();
  let month = state.month + delta;
  let year = state.year;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  if (month > 12) {
    month = 1;
    year += 1;
  }
  state.year = year;
  state.month = month;
  applyMonth(readSnapshot()?.months?.[monthKey(year, month)]);
  renderView();
  pullRemote();
}

function applyProfile(raw) {
  const base = normalizeProfile(raw || {});
  const vorname = String(raw?.vorname ?? "").trim().slice(0, 40);
  const nachname = String(raw?.nachname ?? "").trim().slice(0, 40);
  const combined = [vorname, nachname].filter(Boolean).join(" ");
  return {
    ...base,
    ...readCampaigns(raw),
    vorname,
    nachname,
    display_name: combined || base.display_name,
    id: raw?.id ?? base.id ?? null,
    username: String(raw?.username ?? ""),
    is_admin: raw?.is_admin === true,
    must_change_password: raw?.must_change_password === true,
  };
}

function fullName() {
  return [state.profile.vorname, state.profile.nachname].filter(Boolean).join(" ") || state.profile.display_name || "";
}

function greeting() {
  const name = fullName();
  if (!name) return state.email || (state.demo ? "Demo" : "");
  return `${state.justJoined ? "Hey" : "Willkommen zurück"}, ${name}`;
}

function visibleIds() {
  return orderGroups(state.profile.selected_groups, state.profile.main_groups);
}

function currentCalc() {
  const ids = new Set(visibleIds());
  return calculateMonth({
    profile: state.profile,
    year: state.year,
    month: state.month,
    contracts: state.contracts.filter((row) => ids.has(row.gruppe)),
    daily: state.daily.filter((row) => ids.has(row.gruppe)),
    sick: state.sick,
  });
}

function queueProfile(immediate = false) {
  const profile = state.profile;
  state.engine.queue("profiles", {
    id: state.userId,
    display_name: profile.display_name,
    vorname: profile.vorname,
    nachname: profile.nachname,
    stundenlohn: profile.stundenlohn,
    ziel_stunden_woche: profile.ziel_stunden_woche,
    ziel_stunden_monat: profile.ziel_stunden_monat,
    selected_groups: profile.selected_groups,
    main_groups: profile.main_groups,
    main_group: profile.main_group,
    onboarded: profile.onboarded,
  }, "upsert", immediate ? { immediate: true } : {});
}

function syncAdminNav() {
  const admin = state.profile.is_admin === true && !state.demo;
  document.querySelectorAll("[data-admin]").forEach((node) => {
    node.hidden = !admin;
  });
}

function renderView() {
  syncAdminNav();
  if (!state.demo && state.profile.must_change_password) {
    document.body.classList.remove("is-onboarding");
    document.getElementById("welcome").hidden = true;
    closeOnboard();
    const view = document.getElementById("view");
    view.innerHTML = renderPasswordGate();
    document.getElementById("who").textContent = greeting();
    return;
  }
  document.body.classList.remove("is-onboarding");
  const calc = currentCalc();
  if (state.view === "zugaenge" && state.profile.is_admin !== true) state.view = "uebersicht";
  const views = {
    uebersicht: () => renderOverview(calc),
    vertraege: () => renderVertraege(),
    stunden: () => renderStunden(calc),
    provision: () => renderProvision(calc),
    regelwerk: () => renderRules(),
    profil: () => renderProfile(),
    zugaenge: () => renderAccess(),
  };
  const view = document.getElementById("view");
  view.classList.remove("is-entering");
  view.innerHTML = (views[state.view] || views.uebersicht)();
  void view.offsetWidth;
  view.classList.add("is-entering");
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.view === state.view ? "page" : "false");
  });
  document.getElementById("month-label").textContent = monthLabel(state.year, state.month);
  document.getElementById("who").textContent = greeting();
  if (state.view === "vertraege") {
    adaptBookForm();
    updatePreview();
  }
  paintFigures({ fromZero: true, draw: true });
  if (state.view === "zugaenge") loadAccess();
  if (state.profile.onboarded === false) openOnboard();
  else closeOnboard();
  maybeWelcome();
}

function openOnboard() {
  if (!state.draft) {
    state.draft = {
      step: 1,
      vorname: state.profile.vorname || "",
      nachname: state.profile.nachname || "",
      selected: [...state.profile.selected_groups],
      mains: [...state.profile.main_groups],
    };
  }
  const host = document.getElementById("onboard");
  const card = document.getElementById("onboard-card");
  card.innerHTML = renderOnboarding();
  host.hidden = false;
}

function closeOnboard() {
  const host = document.getElementById("onboard");
  if (host) host.hidden = true;
}

function paintStatus(status) {
  const el = document.getElementById("save-status");
  if (!el || !status) return;
  el.textContent = status.text;
  el.classList.toggle("is-offline", status.text.startsWith("Offline"));
  el.classList.toggle("is-saving", status.text.startsWith("Speichert"));
  if (status.error && status.text.startsWith("Offline") && status.error.message && status.error.message !== "offline") el.title = status.error.message;
  else el.removeAttribute("title");
}

function metric(value, kind) {
  if (value == null || !Number.isFinite(Number(value))) return { text: true, kind };
  return { value: Number(value), kind };
}

function paintFigures(options = {}) {
  const calc = currentCalc();
  const metrics = {
    provision: metric(calc.provision, "euro"),
    brutto: metric(calc.stundenBrutto, "euro"),
    "provision-signed": metric(calc.provision, "signed"),
    wage: metric(state.profile.stundenlohn, "euro"),
  };
  for (const id of visibleIds()) {
    const group = calc.groups[id];
    metrics[`jb-${id}`] = metric(group.jb, "jb");
    metrics[`nettos-${id}`] = metric(group.nettos, "int");
    metrics[`pay-${id}`] = metric(group.provision, "euro");
    metrics[`rate-${id}`] = metric(group.nettosProStunde, "num");
    metrics[`hours-${id}`] = metric(group.stunden, "num");
    metrics[`gap-${id}`] = group.missingNettos === 0 ? { text: "erreicht" } : metric(group.missingNettos, "gap");
    group.milestones.forEach((step, index) => {
      const key = `miss-${id}-${index}`;
      if (step.reached) metrics[key] = { text: "erreicht" };
      else metrics[key] = metric(step.missing, "euro");
    });
  }
  document.querySelectorAll("[data-bind]").forEach((node) => {
    const spec = metrics[node.dataset.bind];
    if (!spec) return;
    if (typeof spec.text === "string") {
      node.removeAttribute("data-kind");
      node.dataset.target = "";
      node.textContent = spec.text;
      return;
    }
    if (spec.value == null) {
      node.dataset.kind = spec.kind || "num";
      node.dataset.target = "";
      return;
    }
    node.dataset.kind = spec.kind;
    node.dataset.target = String(spec.value);
  });
  const weeks = document.querySelector("[data-bind='weeks']");
  if (weeks) weeks.innerHTML = weeksHtml(calc);
  const view = document.getElementById("view");
  playCounts(view, { fromZero: options.fromZero === true });
  growMarks(view, { fromZero: options.fromZero === true });
  if (options.draw) drawStrokes(view);
  const who = document.getElementById("who");
  if (who && document.activeElement?.name !== "vorname" && document.activeElement?.name !== "nachname") {
    who.textContent = greeting();
  }
}

function sparkline(calc) {
  const total = daysInMonth(state.year, state.month);
  const byDay = new Map((calc.days || []).map((day) => [day.datum, day.paidHours || 0]));
  const values = [];
  for (let day = 1; day <= total; day += 1) values.push(byDay.get(isoDate(state.year, state.month, day)) || 0);
  const max = Math.max(1, ...values);
  const width = 280;
  const height = 46;
  const points = values.map((value, index) => {
    const x = (index / Math.max(1, values.length - 1)) * width;
    const y = height - 2 - (value / max) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="1.15" pathLength="1" data-stroke data-stroke-from="1" data-stroke-to="0" data-stroke-array="1"></polyline></svg>`;
}

function renderOverview(calc) {
  const ids = visibleIds();
  const name = fullName() || "Profil";
  return `
    <header class="profile-head" data-spot="hero">
      <p class="kicker">Profil</p>
      <h2>${esc(name)}</h2>
    </header>
    <section class="bento">
      <article class="hero-card hero-card--main">
        <p class="kicker">Aktuelle Provision</p>
        <p class="hero-num is-figure" data-bind="provision"></p>
        ${sparkline(calc)}
      </article>
      <article class="hero-card">
        <p class="kicker">Stunden-Brutto</p>
        <p class="hero-num hero-num--minor is-figure" data-bind="brutto"></p>
      </article>
    </section>
    <section class="jb-grid">
      ${ids.map((id) => `
        <article class="jb-chip tone-${id}">
          <span>${esc(GROUP_RULES[id].label)}</span>
          <strong class="is-figure" data-bind="jb-${id}"></strong>
        </article>`).join("")}
    </section>
    <section class="chart-grid">${chartsHtml(calc, ids)}</section>
    <section class="groups" data-spot="cards">
      ${ids.map((id) => groupCard(calc.groups[id], GROUP_RULES[id])).join("")}
    </section>`;
}

function chartsHtml(calc, ids) {
  if (!ids.length) return `<p class="empty">Keine Kampagne ausgewählt.</p>`;
  const parts = ids.map((id) => ({
    id,
    label: shortName(id),
    value: calc.groups[id].provision,
    text: formatEuro(calc.groups[id].provision),
  }));
  const quotas = ids.filter((id) => GROUP_RULES[id].nettosPerHour != null).map((id) => ({
    id,
    label: shortName(id),
    rate: calc.groups[id].nettosProStunde,
    target: GROUP_RULES[id].nettosPerHour,
  }));
  return `
    <div class="chart-card">${ids.map((id) => jbGauge(id, GROUP_RULES[id].label, calc.groups[id].jb, calc.groups[id].milestones)).join("")}</div>
    <div class="chart-card chart-card--split">
      ${provisionDonut(parts)}
      ${provisionBars(parts)}
    </div>
    <div class="chart-card">${weekBars(calc.weeks, state.profile.ziel_stunden_woche)}</div>
    <div class="chart-card">${quotaBars(quotas)}</div>`;
}

function groupCard(group, rules) {
  const quota = rules.nettosPerHour == null
    ? ""
    : `<div><b>${formatNum(rules.nettosPerHour, 0)}</b><span>Ziel / Std</span></div>
       <div class="quota">${quotaLabel(rules.id, group.missingNettos)}<span>Quote</span></div>`;
  const stamp = group.freigabe
    ? `<span class="stamp is-ok">Freigabe</span>`
    : group.offen
      ? `<span class="stamp is-offen">offen</span>`
      : "";
  return `
    <article class="gcard tone-${rules.id}">
      <header>
        <h2>${esc(rules.label)}</h2>
        <p>${esc(rules.subtitle)}</p>
      </header>
      <div class="nettos" data-spot="nettos">
        <div class="nettos-main"><b class="is-figure" data-bind="nettos-${rules.id}"></b><span>Nettos</span></div>
        <div><b class="is-figure" data-bind="rate-${rules.id}"></b><span>Nettos/Std</span></div>
        <div><b class="is-figure" data-bind="hours-${rules.id}"></b><span>Stunden</span></div>
        ${quota}
      </div>
      <ol class="steps" data-spot="jb">
        ${group.milestones.map((step, index) => `
          <li class="${step.reached ? "is-done" : ""}">
            <span class="dot"></span>
            <span>${esc(step.label)}</span>
            <strong class="is-figure" data-bind="miss-${rules.id}-${index}"></strong>
          </li>`).join("")}
      </ol>
      <footer data-spot="freigabe">
        ${stamp}
        <span>${group.vertraege} ${group.vertraege === 1 ? "Vertrag" : "Verträge"}</span>
        <strong class="is-figure" data-bind="pay-${rules.id}"></strong>
      </footer>
    </article>`;
}

function quotaLabel(id, missing) {
  if (missing == null) return `<b data-bind="gap-${id}">–</b>`;
  if (missing === 0) return `<b class="is-ok" data-bind="gap-${id}">erreicht</b>`;
  return `<b class="is-offen is-figure" data-bind="gap-${id}"></b>`;
}

function renderProvision(calc) {
  return `
    <section class="hero hero--single">
      <article class="hero-card hero-card--main">
        <p class="kicker">Aktuelle Provision</p>
        <p class="hero-num is-figure" data-bind="provision"></p>
      </article>
    </section>
    <section class="prov-list" data-spot="provision">
      ${visibleIds().map((id) => {
        const group = calc.groups[id];
        return `<article class="prov tone-${id}">
          <h2>${esc(GROUP_RULES[id].label)}</h2>
          <p class="is-figure" data-bind="jb-${id}"></p>
          <p><b class="is-figure" data-bind="nettos-${id}"></b> Nettos</p>
          <p class="prov-euro is-figure" data-bind="pay-${id}"></p>
        </article>`;
      }).join("")}
    </section>`;
}

function renderStunden(calc) {
  const ids = visibleIds();
  const day = defaultDay();
  const start = isoDate(state.year, state.month, 1);
  const end = isoDate(state.year, state.month, daysInMonth(state.year, state.month));
  const fields = ids.length
    ? ids.map((id) => `
        <fieldset class="day-group tone-${id}">
          <legend>${esc(GROUP_RULES[id].label)}</legend>
          <label>Nettos <input inputmode="numeric" autocomplete="off" data-kind="daily" data-date="${day}" data-gruppe="${id}" data-field="nettos" value="${shown(dailyValue(day, id, "nettos"), 0)}"></label>
          <label>Stunden <input inputmode="decimal" autocomplete="off" placeholder="7,5" data-kind="daily" data-date="${day}" data-gruppe="${id}" data-field="stunden" value="${shown(dailyValue(day, id, "stunden"), 2)}"></label>
        </fieldset>`).join("")
    : `<p class="empty">Keine Kampagne ausgewählt.</p>`;
  return `
    <section class="hero hero--single" data-spot="stunden">
      <article class="hero-card hero-card--main">
        <p class="kicker">Stunden-Brutto</p>
        <p class="hero-num is-figure" data-bind="brutto"></p>
        <p class="wage-line"><span class="is-figure" data-bind="wage"></span> je Stunde</p>
        <p class="side-line"><span class="is-figure" data-bind="provision-signed"></span> aktuelle Provision</p>
      </article>
    </section>
    <section class="weeks" data-bind="weeks">${weeksHtml(calc)}</section>
    <div class="live-strip">
      ${ids.map((id) => `<span class="tone-${id}"><em>${esc(shortName(id))}</em> <b class="is-figure" data-bind="jb-${id}"></b></span>`).join("")}
    </div>
    <form id="day-form" class="panel day-form" data-spot="tag">
      <p class="kicker">Eintrag</p>
      <h2>Tag</h2>
      <label>Datum <input type="date" name="datum" required min="${start}" max="${end}" value="${day}"></label>
      <div class="day-groups">${fields}</div>
      <label>Krankstunden <input inputmode="decimal" autocomplete="off" placeholder="0,00" data-kind="sick" data-date="${day}" data-field="stunden" value="${shown(sickValue(day), 2)}"></label>
      <p class="lede">Speichert von selbst. Nur die Kampagnen aus dem Profil.</p>
    </form>
    <section class="panel" id="day-board" data-spot="tage">${dayBoardHtml(calc)}</section>`;
}

function defaultDay() {
  const today = berlinParts();
  const iso = isoDate(today.year, today.month, today.day);
  if (iso.startsWith(prefix())) return iso;
  return isoDate(state.year, state.month, 1);
}

function showDay(datum) {
  if (!datum || !String(datum).startsWith(prefix())) return;
  const form = document.getElementById("day-form");
  if (!form) return;
  form.datum.value = datum;
  form.querySelectorAll("[data-kind]").forEach((input) => {
    input.dataset.date = datum;
    if (input.dataset.kind === "sick") input.value = shown(sickValue(datum), 2);
    else input.value = shown(dailyValue(datum, input.dataset.gruppe, input.dataset.field), input.dataset.field === "nettos" ? 0 : 2);
  });
  form.scrollIntoView({ block: "nearest" });
}

function dayBoardHtml(calc) {
  const ids = visibleIds();
  const days = (calc.days || []).filter((day) => dayHasEntry(day, ids)).sort((a, b) => b.datum.localeCompare(a.datum));
  const totals = ids.map((id) => `<p><span>${esc(shortName(id))}</span><b class="is-figure">${esc(formatNum(calc.groups[id].nettos, 0))}</b><span>Nettos</span><b class="is-figure">${esc(formatNum(calc.groups[id].stunden, 2))} h</b></p>`).join("");
  const rows = days.length
    ? days.map((day) => {
        const bits = ids.map((id) => `${shortName(id)} ${formatNum(day.byGroup[id].nettos, 0)} / ${formatNum(day.byGroup[id].stunden, 2)} h`).join(" · ");
        return `<article class="day-line">
          <header>
            <h3>${esc(dayLabel(day.datum))}</h3>
            <div class="access-actions">
              <button type="button" class="ghost" data-action="day-edit" data-id="${day.datum}">Bearbeiten</button>
              <button type="button" class="ghost" data-action="day-delete" data-id="${day.datum}">Löschen</button>
            </div>
          </header>
          <p class="lede">${esc(bits)}${day.sickHours ? ` · Krank ${formatNum(day.sickHours, 2)} h` : ""}</p>
        </article>`;
      }).join("")
    : `<p class="empty">Noch kein Tag in diesem Monat.</p>`;
  return `
    <p class="kicker">Monat</p>
    <h2>Tage</h2>
    <div class="totals">${totals}<p><span>Krank</span><b class="is-figure">${esc(formatNum(calc.sickHours, 2))} h</b></p><p><span>Bezahlt</span><b class="is-figure">${esc(formatNum(calc.paidHours, 2))} h</b></p></div>
    <div class="day-board">${rows}</div>`;
}

function dayHasEntry(day, ids) {
  if (day.sickHours > 0) return true;
  return ids.some((id) => day.byGroup[id].nettos > 0 || day.byGroup[id].stunden > 0);
}

function refreshDayBoard() {
  const board = document.getElementById("day-board");
  if (board) board.innerHTML = dayBoardHtml(currentCalc());
}

function shortName(id) {
  return { bestand: "Bestand", zahn_kalt: "Zahn", sterbe_kalt: "Sterbe", lead: "Lead" }[id];
}

function shown(value, digits) {
  if (!value) return "";
  return esc(formatNum(value, digits));
}

function weeksHtml(calc) {
  const bars = calc.weeks.map((week) => bar(`KW ${week.week}${week.partial ? ` · ${week.days} T.` : ""}`, week.paidHours, week.target, `week-${week.week}`));
  bars.push(bar("Monat", calc.paidHours, state.profile.ziel_stunden_monat, "month-hours"));
  return bars.join("");
}

function bar(label, hours, target, key) {
  const scale = target > 0 ? Math.min(1, hours / target) : 0;
  return `<div class="bar"><div class="bar-top"><span>${esc(label)}</span><span><b class="is-figure" data-bind="${key}" data-kind="hours" data-target="${Number(hours) || 0}"></b> / ${esc(formatNum(target, 0))} h</span></div><div class="track"><span class="fill" data-scale="${scale}" data-scale-key="${key}" data-axis="x"></span></div></div>`;
}

function renderVertraege() {
  if (!visibleIds().length) return `<section class="panel"><h2>Vertrag buchen</h2><p class="empty">Keine Kampagne ausgewählt.</p></section>`;
  const datum = defaultDatum();
  return `
    <div class="contracts">
    <section class="panel book-sheet" data-spot="buchen">
      <h2>Vertrag buchen</h2>
      <form id="book-form" class="book-form">
        <label>Datum <input type="date" name="datum" required value="${datum}"></label>
        <label>Gruppe <select name="gruppe">${groupOptions("bestand")}</select></label>
        <label>Typ <select name="typ"></select></label>
        <label data-sparte-wrap>Sparte <select name="sparte"><option value="sterbe">Sterbe</option><option value="unfall">Unfall</option></select></label>
        <label>Kampagne <input name="kampagne" maxlength="80" autocomplete="off"></label>
        <label>Monatsbeitrag <input name="monatsbeitrag" inputmode="decimal" autocomplete="off" required></label>
        <p id="book-preview" class="preview" aria-live="polite" aria-label="Änderung der aktuellen Provision"></p>
        <button type="submit">Buchen</button>
      </form>
    </section>
    <section class="panel">
      <h2>Letzte Verträge</h2>
      <div id="latest" class="latest">${latestHtml()}</div>
    </section>
    <section class="panel">
      <h2>Alle Verträge</h2>
      <div id="all-contracts" class="all-contracts">${allContractsHtml()}</div>
    </section>
    </div>`;
}

function groupOptions(selected) {
  const ids = visibleIds();
  const current = ids.includes(selected) ? selected : ids[0];
  return ids.map((id) => `<option value="${id}"${id === current ? " selected" : ""}>${esc(GROUP_RULES[id].label)}</option>`).join("");
}

function typOptions(gruppe, selected) {
  const options = gruppe === "lead"
    ? [["lead", "Lead"]]
    : gruppe === "bestand"
      ? [["treue", "Treue"], ["cross_sell", "Cross-Sell"]]
      : [["kalt", "Kalt"]];
  return options.map(([value, label]) => `<option value="${value}"${value === selected ? " selected" : ""}>${label}</option>`).join("");
}

function latestHtml() {
  const rows = sortedContracts().slice(0, 5);
  if (!rows.length) return `<p class="empty">Noch keine Verträge</p>`;
  return rows.map((contract) => `
    <article class="chip tone-${contract.gruppe}">
      <span>${esc(dayLabel(contract.datum))}</span>
      <strong>${esc(GROUP_RULES[contract.gruppe].label)}</strong>
      <em>${esc(formatEuro(contract.monatsbeitrag))}</em>
    </article>`).join("");
}

function allContractsHtml() {
  const rows = sortedContracts();
  if (!rows.length) return `<p class="empty">Noch keine Verträge</p>`;
  return rows.map((contract) => `
    <article class="crow tone-${contract.gruppe}" data-id="${esc(contract.id)}">
      <label>Datum <input type="date" data-edit="datum" value="${esc(contract.datum)}"></label>
      <label>Gruppe <select data-edit="gruppe">${groupOptions(contract.gruppe)}</select></label>
      <label>Typ <select data-edit="typ" data-gruppe="${esc(contract.gruppe)}">${typOptions(contract.gruppe, contract.typ)}</select></label>
      <label data-sparte-wrap ${contract.gruppe === "bestand" && contract.typ === "treue" ? "" : "hidden"}>Sparte <select data-edit="sparte"><option value="sterbe"${contract.sparte === "sterbe" ? " selected" : ""}>Sterbe</option><option value="unfall"${contract.sparte === "unfall" ? " selected" : ""}>Unfall</option></select></label>
      <label>Kampagne <input data-edit="kampagne" maxlength="80" value="${esc(contract.kampagne)}"></label>
      <label>Monatsbeitrag <input data-edit="monatsbeitrag" inputmode="decimal" value="${esc(formatNum(contract.monatsbeitrag, 2))}"></label>
      <button type="button" data-action="delete">Löschen</button>
    </article>`).join("");
}

function sortedContracts() {
  const ids = new Set(visibleIds());
  return state.contracts
    .filter((contract) => ids.has(contract.gruppe) && String(contract.datum || "").startsWith(prefix()))
    .slice()
    .sort((a, b) => String(b.datum).localeCompare(String(a.datum)) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

function defaultDatum() {
  return defaultDay();
}

function adaptBookForm() {
  const form = document.getElementById("book-form");
  if (!form) return;
  const gruppe = form.gruppe.value || "bestand";
  const allowed = gruppe === "lead" ? ["lead"] : gruppe === "bestand" ? ["treue", "cross_sell"] : ["kalt"];
  const nextTyp = allowed.includes(form.typ.value) ? form.typ.value : allowed[0];
  form.typ.innerHTML = typOptions(gruppe, nextTyp);
  form.typ.value = nextTyp;
  form.querySelector("[data-sparte-wrap]").hidden = !(gruppe === "bestand" && nextTyp === "treue");
  const auto = defaultKampagne(gruppe, nextTyp);
  if (!form.kampagne.value || form.kampagne.dataset.auto === form.kampagne.value) {
    form.kampagne.value = auto;
    form.kampagne.dataset.auto = auto;
  }
}

function updatePreview() {
  const node = document.getElementById("book-preview");
  if (!node) return;
  const draft = draftFromForm();
  if (!draft) {
    node.removeAttribute("data-kind");
    node.dataset.target = "";
    node.textContent = "";
    node.className = "preview";
    return;
  }
  const delta = provisionDelta(viewState(), draft).delta;
  node.dataset.bind = "preview";
  node.dataset.kind = "signed";
  node.dataset.target = String(delta);
  node.className = `preview is-figure is-on ${delta > 0 ? "is-up" : delta < 0 ? "is-down" : ""}`;
  animateNode(node);
}

function draftFromForm() {
  const form = document.getElementById("book-form");
  if (!form) return null;
  const amount = parseDeNumber(form.monatsbeitrag.value);
  if (amount == null || !form.datum.value) return null;
  return {
    id: "draft",
    datum: form.datum.value,
    gruppe: form.gruppe.value,
    typ: form.typ.value,
    sparte: form.sparte.value,
    kampagne: form.kampagne.value,
    monatsbeitrag: amount,
  };
}

function bookContract() {
  const form = document.getElementById("book-form");
  if (form && !form.reportValidity()) return;
  const draft = draftFromForm();
  if (!draft) return;
  const contract = normalizeContract({
    ...draft,
    id: crypto.randomUUID(),
    user_id: state.userId,
    kampagne: draft.kampagne || defaultKampagne(draft.gruppe, draft.typ),
    created_at: new Date().toISOString(),
  });
  const delta = provisionDelta(viewState(), contract).delta;
  state.contracts.push(contract);
  markLocal();
  state.engine.queue("contracts", contract, "upsert", { immediate: true });
  showDelta(delta);
  const amount = document.querySelector("#book-form [name=monatsbeitrag]");
  if (amount) {
    amount.value = "";
    amount.focus();
  }
  refreshLists();
  paintFigures();
  updatePreview();
}

function refreshLists() {
  const latest = document.getElementById("latest");
  const all = document.getElementById("all-contracts");
  if (latest) latest.innerHTML = latestHtml();
  if (all) all.innerHTML = allContractsHtml();
}

function showDelta(delta) {
  const pop = document.getElementById("delta-pop");
  pop.hidden = false;
  pop.textContent = formatSignedEuro(delta);
  pop.className = `delta-pop play ${delta > 0 ? "is-up" : delta < 0 ? "is-down" : "is-zero"}`;
  document.getElementById("live").textContent = `Aktuelle Provision ${formatSignedEuro(delta)}`;
  window.setTimeout(() => {
    pop.hidden = true;
    pop.className = "delta-pop";
  }, 1600);
}

function removeContract(id) {
  const index = state.contracts.findIndex((contract) => contract.id === id);
  if (index < 0) return;
  const [removed] = state.contracts.splice(index, 1);
  state.undo = removed;
  markLocal();
  state.engine.queue("contracts", removed, "delete", { immediate: true });
  const undo = document.getElementById("undo");
  undo.hidden = false;
  window.clearTimeout(removeContract.timer);
  removeContract.timer = window.setTimeout(() => {
    undo.hidden = true;
    state.undo = null;
  }, 5000);
  refreshLists();
  paintFigures();
  updatePreview();
}

function undoDelete() {
  if (!state.undo) return;
  const restored = state.undo;
  state.undo = null;
  state.contracts.push(restored);
  markLocal();
  state.engine.queue("contracts", restored, "upsert", { immediate: true });
  document.getElementById("undo").hidden = true;
  refreshLists();
  paintFigures();
  updatePreview();
}

function onField(event) {
  const el = event.target;
  if (el.dataset.draft === "vorname" || el.dataset.draft === "nachname") {
    state.draft[el.dataset.draft] = el.value;
    return;
  }
  if (el.dataset.action === "toggle-group") {
    toggleGroup(el.dataset.id);
    return;
  }
  if (el.name === "datum" && el.closest("#day-form")) {
    showDay(el.value);
    return;
  }
  if (el.closest("#book-form")) {
    if (el.name === "gruppe" || el.name === "typ") adaptBookForm();
    updatePreview();
    return;
  }
  if (el.dataset.kind === "daily" || el.dataset.kind === "sick") {
    saveDayField(el);
    return;
  }
  if (el.dataset.edit) {
    saveContractField(el);
    return;
  }
  if (el.closest("#profile-form")) saveProfileField(el);
}

function onBlurFormat(event) {
  const el = event.target;
  const saves = el instanceof HTMLInputElement && (el.dataset.kind === "daily" || el.dataset.kind === "sick" || el.dataset.edit || el.closest("#profile-form"));
  if (el instanceof HTMLInputElement && el.type !== "date") {
    const numeric = el.dataset.field || el.dataset.edit === "monatsbeitrag" || ["monatsbeitrag", "stundenlohn", "ziel_stunden_woche", "ziel_stunden_monat"].includes(el.name);
    if (numeric && el.value.trim()) {
      const parsed = parseDeNumber(el.value);
      if (parsed != null) {
        const digits = el.dataset.field === "nettos" ? 0 : 2;
        el.value = formatNum(el.dataset.field === "nettos" ? Math.round(parsed) : parsed, digits);
      }
    }
  }
  if (saves) state.engine?.flush();
}

function saveDayField(el) {
  const raw = el.value;
  if (raw.trim() && parseDeNumber(raw) == null) return;
  const parsed = parseDeNumber(raw);
  const datum = el.dataset.date;
  if (el.dataset.kind === "sick") {
    const stunden = round2(Math.max(0, parsed ?? 0));
    const row = { user_id: state.userId, datum, stunden };
    const index = state.sick.findIndex((entry) => entry.datum === datum);
    if (index === -1) state.sick.push(row);
    else state.sick[index] = row;
    markLocal();
    state.engine.queue("sick_hours", row);
  } else {
    const field = el.dataset.field;
    const value = field === "nettos" ? Math.max(0, Math.round(parsed ?? 0)) : round2(Math.max(0, parsed ?? 0));
    const gruppe = el.dataset.gruppe;
    let row = state.daily.find((entry) => entry.datum === datum && entry.gruppe === gruppe);
    if (!row) {
      row = { user_id: state.userId, datum, gruppe, nettos: 0, stunden: 0 };
      state.daily.push(row);
    }
    row[field] = value;
    markLocal();
    state.engine.queue("daily_entries", row);
  }
  paintFigures();
  refreshDayBoard();
}

function removeDay(button, datum) {
  if (!datum) return;
  if (button.dataset.confirm !== "1") {
    button.dataset.confirm = "1";
    button.textContent = "Wirklich löschen";
    return;
  }
  const daily = state.daily.filter((entry) => entry.datum === datum);
  const sick = state.sick.filter((entry) => entry.datum === datum);
  state.daily = state.daily.filter((entry) => entry.datum !== datum);
  state.sick = state.sick.filter((entry) => entry.datum !== datum);
  markLocal();
  for (const row of daily) state.engine.queue("daily_entries", row, "delete", { immediate: true });
  for (const row of sick) state.engine.queue("sick_hours", row, "delete", { immediate: true });
  const form = document.getElementById("day-form");
  if (form?.datum.value === datum) showDay(datum);
  paintFigures();
  refreshDayBoard();
}

function saveContractField(el) {
  const row = el.closest("[data-id]");
  const contract = state.contracts.find((item) => item.id === row.dataset.id);
  if (!contract) return;
  const field = el.dataset.edit;
  if (field === "monatsbeitrag") {
    if (el.value.trim() && parseDeNumber(el.value) == null) return;
    contract.monatsbeitrag = round2(Math.max(0, parseDeNumber(el.value) ?? 0));
  } else {
    contract[field] = el.value;
  }
  const normalized = normalizeContract({ ...contract, user_id: state.userId });
  Object.assign(contract, normalized, { id: contract.id, user_id: state.userId, created_at: contract.created_at });
  const moved = !String(contract.datum).startsWith(prefix());
  if (moved) state.contracts = state.contracts.filter((item) => item.id !== contract.id);
  const typ = row.querySelector("[data-edit=typ]");
  if (typ && typ.dataset.gruppe !== contract.gruppe) {
    typ.innerHTML = typOptions(contract.gruppe, contract.typ);
    typ.dataset.gruppe = contract.gruppe;
  }
  if (typ) typ.value = contract.typ;
  const sparteWrap = row.querySelector("[data-sparte-wrap]");
  if (sparteWrap) sparteWrap.hidden = !(contract.gruppe === "bestand" && contract.typ === "treue");
  markLocal();
  state.engine.queue("contracts", contract);
  if (moved) refreshLists();
  paintFigures();
  updatePreview();
}

function saveProfileField(el) {
  const name = el.name;
  if (!["vorname", "nachname", "stundenlohn", "ziel_stunden_woche", "ziel_stunden_monat"].includes(name)) return;
  const next = { ...state.profile };
  if (name === "vorname" || name === "nachname") next[name] = el.value.slice(0, 40);
  else {
    if (el.value.trim() && parseDeNumber(el.value) == null) return;
    const parsed = parseDeNumber(el.value);
    next[name] = round2(Math.max(0, parsed ?? (name === "stundenlohn" ? DEFAULT_PROFILE.stundenlohn : 0)));
    if (parsed == null && el.value.trim() === "") next[name] = name === "stundenlohn" ? DEFAULT_PROFILE.stundenlohn : 0;
  }
  state.profile = applyProfile(next);
  markLocal();
  queueProfile(false);
  paintFigures();
}

function renderPasswordGate() {
  return `
    <form id="password-gate" class="panel profile-form">
      <p class="kicker">Erster Start</p>
      <h2>Eigenes Passwort</h2>
      <p class="lede">Das Startpasswort gilt nur für die erste Anmeldung.</p>
      <p id="gate-error" class="banner is-bad" hidden></p>
      <label>Neues Passwort <input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
      <label>Wiederholen <input name="password2" type="password" autocomplete="new-password" minlength="8" required></label>
      <button type="submit">Passwort speichern</button>
    </form>`;
}

async function changeOwnPassword(form) {
  const error = document.getElementById("gate-error");
  error.hidden = true;
  if (form.password.value !== form.password2.value) {
    error.textContent = "Die Passwörter stimmen nicht überein.";
    error.hidden = false;
    return;
  }
  const { error: updateError } = await state.supabase.auth.updateUser({ password: form.password.value });
  if (updateError) {
    error.textContent = authMessage(updateError);
    error.hidden = false;
    return;
  }
  const { error: rpcError } = await state.supabase.rpc("clear_password_prompt");
  if (rpcError) {
    error.textContent = "Das Passwort ist neu, der Hinweis konnte aber nicht geschlossen werden.";
    error.hidden = false;
    return;
  }
  state.profile = { ...state.profile, must_change_password: false };
  writeSnapshot();
  renderView();
}

function renderAccess() {
  return `
    <section class="panel" id="access-panel">
      <p class="kicker">Admin</p>
      <h2>Benutzer</h2>
      <p class="lede">Zugänge, Status und Startpasswort. Keine Verträge.</p>
      <div id="access-kpis" class="kpi-row"></div>
      <p id="access-error" class="banner is-bad" hidden></p>
      <div id="access-secret"></div>
      <form id="access-form" class="profile-form">
        <label>Vorname <input name="vorname" maxlength="40" required></label>
        <label>Nachname <input name="nachname" maxlength="40" required></label>
        <label>Benutzername <input name="username" autocapitalize="none" spellcheck="false" required></label>
        <button type="submit">Zugang anlegen</button>
      </form>
      <div id="access-list" class="table-scroll"><p class="empty">Wird geladen…</p></div>
    </section>`;
}

async function adminCall(action, payload = {}) {
  const { data } = await state.supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Nicht angemeldet.");
  const config = window.PROVISIONSDESK_CONFIG || {};
  const response = await fetch(`${config.SUPABASE_URL}/functions/v1/admin-access`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: config.SUPABASE_ANON_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || "Das hat nicht geklappt.");
  return body;
}

function accessError(error) {
  const node = document.getElementById("access-error");
  if (!node) return;
  node.textContent = error?.message || "Das hat nicht geklappt.";
  node.hidden = false;
}

function showSecret(title, password) {
  const node = document.getElementById("access-secret");
  if (!node) return;
  node.innerHTML = `<div class="secret"><p class="kicker">${esc(title)}</p><p class="is-figure">${esc(password)}</p><p class="lede">Einmal anzeigen, dann weitergeben.</p></div>`;
}

async function loadAccess() {
  const list = document.getElementById("access-list");
  if (!list) return;
  try {
    const { accounts } = await adminCall("list");
    const kpis = document.getElementById("access-kpis");
    if (kpis) {
      const online = accounts.filter((account) => account.online).length;
      const today = accounts.filter((account) => account.activeToday).length;
      kpis.innerHTML = `
        <p><span>Zugänge</span><strong class="is-figure">${accounts.length}</strong></p>
        <p><span>Online</span><strong class="is-figure">${online}</strong></p>
        <p><span>Heute aktiv</span><strong class="is-figure">${today}</strong></p>`;
    }
    list.innerHTML = accounts.length ? accessTable(accounts) : `<p class="empty">Noch keine Benutzer.</p>`;
  } catch (error) {
    list.innerHTML = "";
    accessError(error);
  }
}

function accountStatus(account) {
  if (account.locked) return "gesperrt";
  if (account.mustChangePassword) return "Passwort noch nicht geändert";
  return "aktiv";
}

function formatStamp(value) {
  if (!value) return "–";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "–";
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Berlin",
  }).format(date);
}

function campaignNames(ids) {
  return (ids || []).map((id) => GROUP_RULES[id]?.label || id).filter(Boolean).join(", ") || "–";
}

function accessTable(accounts) {
  const rows = accounts.map((account) => {
    const self = account.id === state.userId;
    const start = account.mustChangePassword && account.startPassword ? account.startPassword : "";
    const actions = self
      ? ""
      : `<button type="button" class="ghost" data-action="access-reset" data-id="${esc(account.id)}">Neues Passwort vergeben</button>
         <button type="button" class="ghost" data-action="access-lock" data-id="${esc(account.id)}" data-locked="${account.locked ? "1" : "0"}">${account.locked ? "Entsperren" : "Sperren"}</button>
         <button type="button" class="ghost" data-action="access-delete" data-id="${esc(account.id)}">Löschen</button>`;
    return `<tr>
      <td>${esc(account.vorname || "–")}</td>
      <td>${esc(account.nachname || "–")}</td>
      <td class="is-figure">${esc(account.username || "–")}</td>
      <td>${esc(accountStatus(account))}${account.isAdmin ? " · Admin" : ""}</td>
      <td>${esc(formatStamp(account.createdAt))}</td>
      <td>${esc(formatStamp(account.lastSignInAt))}</td>
      <td>${account.online ? "online" : "–"}</td>
      <td>${account.onboarded ? "ja" : "nein"}</td>
      <td>${esc(campaignNames(account.campaigns))}</td>
      <td class="is-figure">${start ? esc(start) : "–"}</td>
      <td class="access-actions">${actions}</td>
    </tr>`;
  }).join("");
  return `<table class="user-table">
    <thead><tr>
      <th>Vorname</th><th>Nachname</th><th>Benutzername</th><th>Status</th>
      <th>Angelegt</th><th>Letzter Login</th><th>Online</th><th>Onboarding</th>
      <th>Kampagnen</th><th>Startpasswort</th><th></th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

async function createAccess(form) {
  const problem = usernameError(form.username.value);
  if (problem) {
    accessError(new Error(problem));
    return;
  }
  try {
    const result = await adminCall("create", {
      vorname: form.vorname.value,
      nachname: form.nachname.value,
      username: form.username.value,
    });
    form.reset();
    showSecret("Startpasswort", result.password);
    await loadAccess();
  } catch (error) {
    accessError(error);
  }
}

async function resetAccess(userId) {
  try {
    const result = await adminCall("reset", { userId });
    showSecret("Neues Passwort", result.password);
    await loadAccess();
  } catch (error) {
    accessError(error);
  }
}

async function lockAccess(userId, locked) {
  try {
    await adminCall("lock", { userId, locked });
    await loadAccess();
  } catch (error) {
    accessError(error);
  }
}

async function deleteAccess(button, userId) {
  if (button.dataset.confirm !== "1") {
    button.dataset.confirm = "1";
    button.textContent = "Wirklich löschen";
    return;
  }
  try {
    await adminCall("delete", { userId });
    await loadAccess();
  } catch (error) {
    accessError(error);
  }
}

function renderProfile() {
  const profile = state.profile;
  const draft = { selected: profile.selected_groups, mains: profile.main_groups };
  return `
    <form id="profile-form" class="panel profile-form" data-spot="profil">
      <h2>Profil</h2>
      <label>Vorname <input name="vorname" maxlength="40" required value="${esc(profile.vorname)}" autocomplete="given-name"></label>
      <label>Nachname <input name="nachname" maxlength="40" required value="${esc(profile.nachname)}" autocomplete="family-name"></label>
      <label>Stundenlohn <input name="stundenlohn" inputmode="decimal" value="${esc(formatNum(profile.stundenlohn, 2))}"></label>
      <label>Ziel pro Woche <input name="ziel_stunden_woche" inputmode="decimal" value="${esc(formatNum(profile.ziel_stunden_woche, 0))}"></label>
      <label>Ziel pro Monat <input name="ziel_stunden_monat" inputmode="decimal" value="${esc(formatNum(profile.ziel_stunden_monat, 0))}"></label>
      <h2>Kampagnen</h2>
      <div class="camps">${campaignEditor(draft)}</div>
      <button type="button" class="ghost" data-action="start-tour">Anleitung</button>
    </form>`;
}

function renderOnboarding() {
  const draft = state.draft;
  const step = draft.step || 1;
  const body = step === 1
    ? `<label>Vorname <input data-draft="vorname" maxlength="40" autocomplete="given-name" value="${esc(draft.vorname)}"></label>
       <label>Nachname <input data-draft="nachname" maxlength="40" autocomplete="family-name" value="${esc(draft.nachname)}"></label>`
    : step === 2
      ? `<div class="camps">${campaignEditor(draft, { rank: false })}</div>`
      : `<div class="camps">${campaignEditor(draft, { rank: true, onlySelected: true })}</div>`;
  const title = step === 1 ? "Wie heißt du?" : step === 2 ? "Was telefonierst du?" : "Was ist deine Hauptkampagne?";
  const hint = step === 3 ? "Mehrere gehen auch. Die oberste steht auf der Übersicht zuerst." : step === 2 ? "Alles, was du telefonierst. Später kannst du eine Kampagne im Profil dazunehmen." : "Vorname und Nachname. Beides bleibt im Profil änderbar.";
  return `
    <section class="panel onboard">
      <p class="kicker">Schritt ${step} von 3</p>
      <div class="steps-nav" aria-hidden="true">${[1, 2, 3].map((item) => `<span class="${item === step ? "is-now" : item < step ? "is-done" : ""}"></span>`).join("")}</div>
      <h2 id="onboard-title">${title}</h2>
      <p class="lede">${hint}</p>
      ${body}
      ${state.draftError ? `<p class="banner is-bad">${esc(state.draftError)}</p>` : ""}
      <div class="onboard-nav">
        ${step > 1 ? `<button type="button" class="ghost" data-action="onboard-back">Zurück</button>` : ""}
        <button type="button" data-action="${step === 3 ? "finish-onboarding" : "onboard-next"}">${step === 3 ? "Los geht’s" : "Weiter"}</button>
      </div>
    </section>`;
}

function campaignEditor(draft, { rank = true, onlySelected = false } = {}) {
  const ids = onlySelected ? draft.selected : CAMPAIGN_ORDER;
  return ids.map((id) => {
    const rules = GROUP_RULES[id];
    const on = draft.selected.includes(id);
    const place = draft.mains.indexOf(id);
    const choice = onlySelected
      ? `<span class="check"><span><strong>${esc(rules.label)}</strong><small>${esc(rules.subtitle)}</small></span></span>`
      : `<label class="check"><input type="checkbox" data-action="toggle-group" data-id="${id}" ${on ? "checked" : ""}><span><strong>${esc(rules.label)}</strong><small>${esc(rules.subtitle)}</small></span></label>`;
    return `
      <article class="camp ${on ? "is-on" : ""}">
        ${choice}
        ${rank && on ? `<div class="rank">
          <button type="button" data-action="toggle-main" data-id="${id}" class="${place >= 0 ? "is-main" : ""}">${place >= 0 ? `Haupt ${place + 1}` : "Haupt"}</button>
          ${place >= 0 ? `<button type="button" data-action="main-up" data-id="${id}" aria-label="Höher">↑</button><button type="button" data-action="main-down" data-id="${id}" aria-label="Tiefer">↓</button>` : ""}
        </div>` : ""}
      </article>`;
  }).join("");
}

function mutateCampaigns(change) {
  if (state.profile.onboarded === false) {
    if (!state.draft) state.draft = { step: 1, vorname: "", nachname: "", selected: [], mains: [] };
    change(state.draft);
    state.draft.mains = state.draft.mains.filter((id) => state.draft.selected.includes(id));
    renderView();
    return;
  }
  const draft = { selected: [...state.profile.selected_groups], mains: [...state.profile.main_groups] };
  change(draft);
  draft.mains = draft.mains.filter((id) => draft.selected.includes(id));
  if (!draft.selected.length) return;
  state.profile = applyProfile({
    ...state.profile,
    selected_groups: draft.selected,
    main_groups: draft.mains,
    main_group: draft.mains[0] ?? null,
    onboarded: true,
  });
  markLocal();
  queueProfile(false);
  renderView();
}

function toggleGroup(id) {
  mutateCampaigns((draft) => {
    if (draft.selected.includes(id)) {
      if (draft.selected.length === 1 && state.profile.onboarded !== false) return;
      draft.selected = draft.selected.filter((item) => item !== id);
    } else if (CAMPAIGN_ORDER.includes(id)) draft.selected = [...draft.selected, id];
  });
}

function toggleMain(id) {
  mutateCampaigns((draft) => {
    if (!draft.selected.includes(id)) return;
    draft.mains = draft.mains.includes(id) ? draft.mains.filter((item) => item !== id) : [...draft.mains, id];
  });
}

function moveMain(id, direction) {
  mutateCampaigns((draft) => {
    const index = draft.mains.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= draft.mains.length) return;
    const copy = draft.mains.slice();
    [copy[index], copy[next]] = [copy[next], copy[index]];
    draft.mains = copy;
  });
}

function onboardNext() {
  const vor = document.querySelector("[data-draft=vorname]");
  const nach = document.querySelector("[data-draft=nachname]");
  if (vor) state.draft.vorname = vor.value;
  if (nach) state.draft.nachname = nach.value;
  const draft = state.draft;
  if (draft.step === 1 && (!draft.vorname.trim() || !draft.nachname.trim())) {
    state.draftError = "Bitte Vorname und Nachname eintragen.";
    renderView();
    return;
  }
  if (draft.step === 2 && !draft.selected.length) {
    state.draftError = "Wähle mindestens eine Kampagne.";
    renderView();
    return;
  }
  state.draftError = "";
  draft.step = Math.min(3, draft.step + 1);
  renderView();
}

function onboardBack() {
  state.draftError = "";
  state.draft.step = Math.max(1, state.draft.step - 1);
  renderView();
}

function finishOnboarding() {
  const draft = state.draft || { vorname: "", nachname: "", selected: [], mains: [] };
  const selected = draft.selected || [];
  const mains = (draft.mains || []).filter((id) => selected.includes(id));
  if (!draft.vorname.trim() || !draft.nachname.trim() || !selected.length || !mains.length) {
    state.draftError = "Bitte mindestens eine Hauptkampagne wählen.";
    renderView();
    return;
  }
  state.draftError = "";
  state.justJoined = true;
  state.profile = applyProfile({
    ...state.profile,
    vorname: draft.vorname,
    nachname: draft.nachname,
    selected_groups: selected,
    main_groups: mains,
    main_group: mains[0],
    onboarded: true,
  });
  state.draft = null;
  state.view = "uebersicht";
  markLocal();
  queueProfile(true);
  renderView();
}

function welcomeKey() {
  return `provisionsdesk.welcome.${state.userId || "demo"}`;
}

const TOUR = [
  { view: "uebersicht", spot: "hero", title: "Übersicht", body: "Startseite des Monats. Oben die aktuelle Provision und das Stunden-Brutto, darunter nur die Kampagnen aus dem Profil." },
  { view: "uebersicht", spot: "cards", title: "Kampagnen", body: "Jede Karte bleibt für sich. Bestand, Zahn Kalt, Sterbe Kalt und Lead werden nie zusammengerechnet." },
  { view: "uebersicht", spot: "jb", title: "JB-Stufen", body: "JB POS ist die Summe der Monatsbeiträge mal 12, geteilt durch die Nettos. Die Marken zeigen, welcher Betrag zur nächsten Stufe fehlt." },
  { view: "uebersicht", spot: "nettos", title: "Nettos und Ziel", body: "Nettos sind die abgeschlossenen Gespräche. Nettos je Stunde wird mit der Quote verglichen, nicht mit der Zahl der Verträge." },
  { view: "vertraege", spot: "buchen", title: "Vertrag buchen", body: "Der Betrag rechnet die Gruppe sofort neu. Die Vorschau ist die Differenz der aktuellen Provision, nicht der alte Satz." },
  { view: "provision", spot: "provision", title: "Provision", body: "Eine Seite für alle gewählten Kampagnen: JB, Nettos und der Euro-Betrag, der bei erfüllter Freigabe zählt." },
  { view: "stunden", spot: "stunden", title: "Stunden und Lohn", body: "Tageswerte je Kampagne plus Krankheitsstunden. Das Brutto ist nur die bezahlten Stunden mal Stundenlohn." },
  { view: "stunden", spot: "tag", title: "Tag eintragen", body: "Das Datum steht auf heute. Stunden mit Komma, zum Beispiel 7,5, und die Nettos je angehakter Kampagne. Krankstunden zählen nur als bezahlte Zeit. Der Eintrag speichert sofort. In der Liste lässt sich ein Tag ändern oder löschen." },
  { view: "uebersicht", spot: "freigabe", title: "Freigabe", body: "Frei heißt, die Quote steht und das JB die erste Stufe erreicht. Offen heißt, Quote oder Stufe fehlen. Darunter ist die Provision 0." },
  { view: "regelwerk", spot: "regeln", title: "Regelwerk", body: "Alle Sätze und Grenzen stehen nur hier. Die anderen Seiten bleiben ohne Fußnoten." },
  { view: "profil", spot: "nav-profil", title: "Profil", body: "Name, Lohn, Ziele und Kampagnen. Eine neue Kampagne wird hier angehakt. Die Anleitung lässt sich jederzeit neu öffnen." },
  { view: "uebersicht", spot: "autosave", title: "Autosave", body: "Es gibt keinen Speichern-Knopf. Der Status heißt Gespeichert, Speichert… oder Offline – wird nachgeholt." },
];

function tourKey() {
  return `provisionsdesk.tour.${state.userId || "demo"}`;
}

function startTour() {
  state.touring = true;
  state.tour = 0;
  document.body.classList.add("is-tour");
  closeLayer(document.getElementById("welcome"));
  showTour();
}

function showTour() {
  const step = TOUR[state.tour];
  state.view = step.view;
  renderView();
  document.querySelectorAll(".is-spot").forEach((node) => node.classList.remove("is-spot"));
  document.querySelectorAll(`[data-spot="${step.spot}"]`).forEach((node) => node.classList.add("is-spot"));
  const box = document.getElementById("tour");
  if (box.hidden) openLayer(box);
  document.getElementById("tour-progress").textContent = `${state.tour + 1} / ${TOUR.length}`;
  document.getElementById("tour-title").textContent = step.title;
  document.getElementById("tour-body").textContent = step.body;
  document.getElementById("tour-next").textContent = state.tour === TOUR.length - 1 ? "Fertig" : "Weiter";
}

function nextTour() {
  if (state.tour >= TOUR.length - 1) endTour();
  else {
    state.tour += 1;
    showTour();
  }
}

function endTour() {
  localStorage.setItem(tourKey(), "1");
  state.touring = false;
  state.tour = null;
  document.body.classList.remove("is-tour");
  document.querySelectorAll(".is-spot").forEach((node) => node.classList.remove("is-spot"));
  state.view = "uebersicht";
  renderView();
  closeLayer(document.getElementById("tour"), () => maybeWelcome());
}

function maybeWelcome() {
  const modal = document.getElementById("welcome");
  if (!modal || state.touring || state.profile.onboarded === false || !document.getElementById("tour").hidden || !document.getElementById("onboard").hidden) return;
  if (!localStorage.getItem(tourKey())) {
    startTour();
    return;
  }
  if (sessionStorage.getItem(welcomeKey()) || !modal.hidden) return;
  const calc = currentCalc();
  const mains = state.profile.main_groups.length ? state.profile.main_groups : visibleIds();
  document.getElementById("welcome-title").textContent = greeting();
  document.getElementById("welcome-body").innerHTML = `
    <div class="welcome-grid">
      <p><span>Aktuelle Provision</span><strong class="is-figure" data-bind="welcome-provision" data-kind="euro" data-target="${calc.provision}" data-from="0"></strong></p>
      <p><span>Stunden-Brutto</span><strong class="is-figure" data-bind="welcome-brutto" data-kind="euro" data-target="${calc.stundenBrutto}" data-from="0"></strong></p>
    </div>
    <ul class="welcome-list">
      ${mains.map((id) => {
        const group = calc.groups[id];
        const ziel = GROUP_RULES[id].nettosPerHour;
        const rate = group.nettosProStunde == null ? "–" : formatNum(group.nettosProStunde, 1);
        const quota = ziel == null ? "" : ` / Ziel ${formatNum(ziel, 0)}`;
        return `<li><strong>${esc(GROUP_RULES[id].label)}</strong><span class="is-figure" data-bind="welcome-jb-${id}" data-kind="jb" data-target="${group.jb ?? ""}" data-from="0"></span><span>${esc(rate)} Nettos/Std${esc(quota)}</span></li>`;
      }).join("")}
    </ul>`;
  openLayer(modal);
  playCounts(modal, { fromZero: true });
}

function dismissWelcome() {
  sessionStorage.setItem(welcomeKey(), "1");
  closeLayer(document.getElementById("welcome"));
}

function renderRules() {
  return `
    <article class="rules" data-spot="regeln">
      <h2>Regelwerk</h2>
      <section>
        <h3>Gruppen</h3>
        <p>Bestand, Zahn Kalt, Sterbe Kalt und Lead bleiben getrennt. Beiträge, Nettos, Stunden, JB und Provision werden nicht über Gruppen hinweg vermischt.</p>
        <p>Bestand umfasst Sterbegeld Bestand und Unfall. Zahn Kalt steht für Zahn und Zahn Neu, Sterbe Kalt für Sterbegeld Kalt und Sterbegeld Kalt Neu.</p>
      </section>
      <section>
        <h3>JB POS</h3>
        <p>JB POS = Summe der Monatsbeiträge × 12 ÷ Nettos der Gruppe. Die Anzeige ist eine Zahl, zum Beispiel 10,9 JB POS.</p>
        <p>Bestand und Zahn Kalt zeigen die Meilensteine JB 9, JB 10 und JB 11. Sterbe Kalt zeigt JB 10, JB 11 und JB 12. Die unteren Meilensteine gelten ab dem Wert, der oberste erst knapp darüber. Der fehlende Betrag ist Ziel × Nettos ÷ 12 minus die bisherige Summe.</p>
      </section>
      <section>
        <h3>Provision</h3>
        <p>Bestand je Vertrag: unter 9 ist 0 €, ab 9 bis unter 10 sind es 5 €, ab 10 bis einschließlich 11 sind es 15 €, über 11 sind es 20 €.</p>
        <p>Zahn Kalt je Vertrag: unter 9 ist 0 €, ab 9 bis unter 10 sind es 10 €, ab 10 bis einschließlich 11 sind es 15 €, über 11 sind es 20 €.</p>
        <p>Sterbe Kalt je Vertrag: unter 10 ist 0 €, ab 10 bis unter 11 sind es 10 €, ab 11 bis einschließlich 12 sind es 15 €, über 12 sind es 20 €.</p>
        <p>Lead zahlt 5 € je Vertrag, sobald das Lead-JB über 60 liegt. Darunter ist die Provision 0 €.</p>
        <p>Die aktuelle Provision ist diese Summe nur für Gruppen mit Freigabe. Ohne Freigabe bleibt die Gruppe bei 0 €.</p>
      </section>
      <section>
        <h3>Treue-Bonus</h3>
        <p>Nur Bestand, nur Typ Treue, nur bei Bestand-JB über 11. Sterbe: 30 € je Vertrag, wenn der durchschnittliche Monatsbeitrag dieser Treue-Sterbe-Verträge mindestens 30 € beträgt, sonst die Staffel. Unfall: 30 € je Vertrag, wenn der Durchschnitt über 15 € liegt, sonst die Staffel. Zahn Kalt und Sterbe Kalt haben keinen Treue-Bonus.</p>
      </section>
      <section>
        <h3>Freigabe</h3>
        <p>Bestand: JB mindestens 9 und mindestens 8 Nettos je Bestand-Stunde. Zahn Kalt: JB mindestens 9 und mindestens 9 Nettos je Stunde. Sterbe Kalt: JB mindestens 10 und mindestens 9 Nettos je Stunde. Lead: JB über 60.</p>
        <p>Der Status „offen“ steht nur, wenn die Nettos-Quote fehlt oder das JB unter der ersten Stufe der Gruppe liegt: Bestand und Zahn Kalt unter 9, Sterbe Kalt unter 10. Lead hat keine Nettos-Quote, dort steht „offen“ nur bei JB unter 9.</p>
        <p>Neben der Freigabe stehen die Anzahl der Verträge und die Provision der Gruppe. Nettos und Verträge sind getrennte Eingaben: das JB teilt die Beitragssumme durch die Nettos, nicht durch die Anzahl der Verträge.</p>
      </section>
      <section>
        <h3>Stunden und Lohn</h3>
        <p>Krankheitsstunden zählen als bezahlte Stunden im Monat und in der Kalenderwoche. Sie zählen nicht als Kampagnenstunden und ändern Nettos je Stunde und JB nicht.</p>
        <p>Stunden-Brutto = bezahlte Stunden × Stundenlohn. Die aktuelle Provision steht daneben und wird nicht in das Stunden-Brutto gerechnet.</p>
        <p>Die Ziele sind 35 Stunden je Kalenderwoche und 140 Stunden im Monat, änderbar im Profil. Teilwochen zeigen nur die Tage, die in den gewählten Monat fallen.</p>
      </section>
      <section>
        <h3>Speichern</h3>
        <p>Eingaben werden automatisch gespeichert. Ohne Verbindung bleiben sie auf dem Gerät und werden nachgeholt.</p>
      </section>
    </article>`;
}

function dailyValue(datum, gruppe, field) {
  return state.daily.find((entry) => entry.datum === datum && entry.gruppe === gruppe)?.[field] || 0;
}

function sickValue(datum) {
  return state.sick.find((entry) => entry.datum === datum)?.stunden || 0;
}

function coerceDaily(row) {
  return {
    user_id: row.user_id,
    datum: String(row.datum).slice(0, 10),
    gruppe: row.gruppe,
    nettos: Math.max(0, Math.round(Number(row.nettos) || 0)),
    stunden: round2(Math.max(0, Number(row.stunden) || 0)),
  };
}

function coerceSick(row) {
  return {
    user_id: row.user_id,
    datum: String(row.datum).slice(0, 10),
    stunden: round2(Math.max(0, Number(row.stunden) || 0)),
  };
}
