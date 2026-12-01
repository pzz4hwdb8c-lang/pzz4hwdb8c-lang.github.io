import {
  DEFAULT_PROFILE,
  GROUP_ORDER,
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
  profile: normalizeProfile(DEFAULT_PROFILE),
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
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
  document.getElementById("form-signup").addEventListener("submit", onSignup);
  document.getElementById("form-forgot").addEventListener("submit", onForgot);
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
  const { error } = await state.supabase.auth.signInWithPassword({
    email: form.email.value.trim(),
    password: form.password.value,
  });
  if (error) showAuthError(authMessage(error));
}

async function onSignup(event) {
  event.preventDefault();
  clearAuthMessages();
  const form = event.currentTarget;
  if (form.password.value !== form.password2.value) {
    showAuthError("Die Passwörter stimmen nicht überein.");
    return;
  }
  const { data, error } = await state.supabase.auth.signUp({
    email: form.email.value.trim(),
    password: form.password.value,
    options: { emailRedirectTo: appBaseUrl() },
  });
  if (error) {
    showAuthError(authMessage(error));
    return;
  }
  if (!data.session) showAuthInfo("Bitte bestätigen Sie den Link in der E-Mail. Danach können Sie sich anmelden.");
}

async function onForgot(event) {
  event.preventDefault();
  clearAuthMessages();
  const { error } = await state.supabase.auth.resetPasswordForEmail(event.currentTarget.email.value.trim(), {
    redirectTo: appBaseUrl(),
  });
  if (error) showAuthError(authMessage(error));
  else showAuthInfo("Wenn die Adresse bekannt ist, ist der Link unterwegs.");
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
  if (text.includes("invalid login") || text.includes("invalid credentials")) return "E-Mail oder Passwort ist falsch.";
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
  const snap = readSnapshot();
  state.profile = normalizeProfile({ id: state.userId, ...(snap?.profile || {}) });
  applyMonth(snap?.months?.[monthKey(state.year, state.month)]);
  state.engine = new SyncEngine({
    userId: state.userId,
    storage: localStorage,
    repo: state.repo,
    debounceMs: 400,
    onStatus: paintStatus,
  });
  state.mode = "app";
  document.getElementById("auth").hidden = true;
  document.getElementById("app").hidden = false;
  document.getElementById("mode-badge").hidden = !demo;
  bindAppOnce();
  renderView();
  state.engine.emit();
  if (!state.netBound) {
    state.netBound = true;
    window.addEventListener("online", () => state.engine?.flush());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") state.engine?.flush();
    });
  }
  await pullRemote();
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
  });
  view.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    if (button.dataset.action === "delete") removeContract(button.closest("[data-id]").dataset.id);
  });
}

async function logout() {
  await state.engine?.flush();
  if (state.supabase && !state.demo) await state.supabase.auth.signOut();
  state.demo = false;
  state.userId = null;
  state.bootedFor = null;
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
  return {
    profile: state.profile,
    year: state.year,
    month: state.month,
    contracts: state.contracts,
    daily: state.daily,
    sick: state.sick,
  };
}

function currentCalc() {
  return calculateMonth(viewState());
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
      serverProfile = { id: userId, ...DEFAULT_PROFILE };
      await state.repo.upsert("profiles", { id: userId, display_name: "", stundenlohn: 13.9, ziel_stunden_woche: 35, ziel_stunden_monat: 140 });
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
    state.profile = normalizeProfile(mergeProfile(serverProfile, state.profile, state.engine.outbox) || serverProfile);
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

function renderView() {
  const calc = currentCalc();
  const views = {
    uebersicht: () => renderOverview(calc),
    vertraege: () => renderVertraege(),
    stunden: () => renderStunden(calc),
    provision: () => renderProvision(calc),
    regelwerk: () => renderRules(),
    profil: () => renderProfile(),
  };
  document.getElementById("view").innerHTML = (views[state.view] || views.uebersicht)();
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.view === state.view ? "page" : "false");
  });
  document.getElementById("month-label").textContent = monthLabel(state.year, state.month);
  document.getElementById("who").textContent = state.profile.display_name || state.email || (state.demo ? "Demo" : "");
  if (state.view === "vertraege") {
    adaptBookForm();
    updatePreview();
  }
  paintFigures();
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

function paintFigures() {
  const calc = currentCalc();
  const set = (key, text) => {
    document.querySelectorAll(`[data-bind="${key}"]`).forEach((node) => {
      node.textContent = text;
    });
  };
  set("provision", formatEuro(calc.provision));
  set("brutto", formatEuro(calc.stundenBrutto));
  set("side", `${formatSignedEuro(calc.provision)} aktuelle Provision`);
  set("wage", `${formatEuro(state.profile.stundenlohn)} je Stunde`);
  for (const id of GROUP_ORDER) {
    set(`jb-${id}`, formatJb(calc.groups[id].jb));
    set(`nettos-${id}`, String(calc.groups[id].nettos));
    set(`pay-${id}`, formatEuro(calc.groups[id].provision));
  }
  const weeks = document.querySelector("[data-bind='weeks']");
  if (weeks) weeks.innerHTML = weeksHtml(calc);
  const who = document.getElementById("who");
  if (who && document.activeElement?.name !== "display_name") {
    who.textContent = state.profile.display_name || state.email || (state.demo ? "Demo" : "");
  }
}

function renderOverview(calc) {
  return `
    <section class="hero">
      <article class="hero-card hero-card--main">
        <p class="kicker">Aktuelle Provision</p>
        <p class="hero-num" data-bind="provision">${esc(formatEuro(calc.provision))}</p>
      </article>
      <article class="hero-card">
        <p class="kicker">Stunden-Brutto</p>
        <p class="hero-num hero-num--minor" data-bind="brutto">${esc(formatEuro(calc.stundenBrutto))}</p>
      </article>
    </section>
    <section class="jb-grid">
      ${GROUP_ORDER.map((id) => `
        <article class="jb-chip tone-${id}">
          <span>${esc(GROUP_RULES[id].label)}</span>
          <strong data-bind="jb-${id}">${esc(formatJb(calc.groups[id].jb))}</strong>
        </article>`).join("")}
    </section>
    <section class="groups">
      ${GROUP_ORDER.map((id) => groupCard(calc.groups[id], GROUP_RULES[id])).join("")}
    </section>`;
}

function groupCard(group, rules) {
  const quota = rules.nettosPerHour == null
    ? ""
    : `<div><b>${formatNum(rules.nettosPerHour, 0)}</b><span>Ziel / Std</span></div>
       <div class="quota">${quotaLabel(group.missingNettos)}<span>Quote</span></div>`;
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
      <div class="nettos">
        <div class="nettos-main"><b>${group.nettos}</b><span>Nettos</span></div>
        <div><b>${formatNum(group.nettosProStunde, 1)}</b><span>Nettos/Std</span></div>
        <div><b>${formatNum(group.stunden, 1)}</b><span>Stunden</span></div>
        ${quota}
      </div>
      <ol class="steps">
        ${group.milestones.map((step) => `
          <li class="${step.reached ? "is-done" : ""}">
            <span class="dot">${step.reached ? "✓" : ""}</span>
            <span>${esc(step.label)}</span>
            <strong>${step.reached ? "erreicht" : step.missing == null ? "–" : esc(formatEuro(step.missing))}</strong>
          </li>`).join("")}
      </ol>
      <footer>
        ${stamp}
        <span>${group.vertraege} ${group.vertraege === 1 ? "Vertrag" : "Verträge"}</span>
        <strong data-bind="pay-${rules.id}">${esc(formatEuro(group.provision))}</strong>
      </footer>
    </article>`;
}

function quotaLabel(missing) {
  if (missing == null) return `<b>–</b>`;
  if (missing === 0) return `<b class="is-ok">erreicht</b>`;
  return `<b class="is-offen">${missing} fehlen</b>`;
}

function renderProvision(calc) {
  return `
    <section class="hero hero--single">
      <article class="hero-card hero-card--main">
        <p class="kicker">Aktuelle Provision</p>
        <p class="hero-num" data-bind="provision">${esc(formatEuro(calc.provision))}</p>
      </article>
    </section>
    <section class="prov-list">
      ${GROUP_ORDER.map((id) => {
        const group = calc.groups[id];
        return `<article class="prov tone-${id}">
          <h2>${esc(GROUP_RULES[id].label)}</h2>
          <p data-bind="jb-${id}">${esc(formatJb(group.jb))}</p>
          <p><b data-bind="nettos-${id}">${group.nettos}</b> Nettos</p>
          <p class="prov-euro" data-bind="pay-${id}">${esc(formatEuro(group.provision))}</p>
        </article>`;
      }).join("")}
    </section>`;
}

function renderStunden(calc) {
  const count = daysInMonth(state.year, state.month);
  const head = ["Tag", ...GROUP_ORDER.flatMap((id) => [`${shortName(id)} Nettos`, `${shortName(id)} Std`]), "Krank"];
  const rows = [];
  for (let day = 1; day <= count; day += 1) rows.push(dayRow(isoDate(state.year, state.month, day)));
  return `
    <section class="hero hero--single">
      <article class="hero-card hero-card--main">
        <p class="kicker">Stunden-Brutto</p>
        <p class="hero-num" data-bind="brutto">${esc(formatEuro(calc.stundenBrutto))}</p>
        <p class="wage-line" data-bind="wage">${esc(formatEuro(state.profile.stundenlohn))} je Stunde</p>
        <p class="side-line" data-bind="side">${esc(formatSignedEuro(calc.provision))} aktuelle Provision</p>
      </article>
    </section>
    <section class="weeks" data-bind="weeks">${weeksHtml(calc)}</section>
    <div class="live-strip">
      ${GROUP_ORDER.map((id) => `<span class="tone-${id}"><em>${esc(shortName(id))}</em> <b data-bind="jb-${id}">${esc(formatJb(calc.groups[id].jb))}</b></span>`).join("")}
    </div>
    <div class="day-scroll">
      <div class="days">
        <div class="day day-head">${head.map((label) => `<span>${esc(label)}</span>`).join("")}</div>
        ${rows.join("")}
      </div>
    </div>`;
}

function shortName(id) {
  return { bestand: "Bestand", zahn_kalt: "Zahn", sterbe_kalt: "Sterbe", lead: "Lead" }[id];
}

function dayRow(datum) {
  const today = isoDate(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
  const cells = GROUP_ORDER.map((id) => `
    <label><span>${esc(shortName(id))} Nettos</span><input inputmode="numeric" autocomplete="off" data-kind="daily" data-date="${datum}" data-gruppe="${id}" data-field="nettos" value="${shown(dailyValue(datum, id, "nettos"), 0)}"></label>
    <label><span>${esc(shortName(id))} Std</span><input inputmode="decimal" autocomplete="off" data-kind="daily" data-date="${datum}" data-gruppe="${id}" data-field="stunden" value="${shown(dailyValue(datum, id, "stunden"), 2)}"></label>`).join("");
  return `<div class="day${datum === today ? " is-today" : ""}" data-date="${datum}"><h3>${esc(dayLabel(datum))}</h3>${cells}<label><span>Krank</span><input inputmode="decimal" autocomplete="off" data-kind="sick" data-date="${datum}" data-field="stunden" value="${shown(sickValue(datum), 2)}"></label></div>`;
}

function shown(value, digits) {
  if (!value) return "";
  return esc(formatNum(value, digits));
}

function weeksHtml(calc) {
  const bars = calc.weeks.map((week) => bar(`KW ${week.week}${week.partial ? ` · ${week.days} T.` : ""}`, week.paidHours, week.target));
  bars.push(bar("Monat", calc.paidHours, state.profile.ziel_stunden_monat));
  return bars.join("");
}

function bar(label, hours, target) {
  const width = target > 0 ? Math.min(100, (hours / target) * 100) : 0;
  return `<div class="bar"><div class="bar-top"><span>${esc(label)}</span><span>${esc(formatHours(hours))} / ${esc(formatNum(target, 0))} h</span></div><div class="track"><span style="width:${width}%"></span></div></div>`;
}

function renderVertraege() {
  const datum = defaultDatum();
  return `
    <section class="panel">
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
    </section>`;
}

function groupOptions(selected) {
  return GROUP_ORDER.map((id) => `<option value="${id}"${id === selected ? " selected" : ""}>${esc(GROUP_RULES[id].label)}</option>`).join("");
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
  return state.contracts
    .filter((contract) => String(contract.datum || "").startsWith(prefix()))
    .slice()
    .sort((a, b) => String(b.datum).localeCompare(String(a.datum)) || String(b.created_at || "").localeCompare(String(a.created_at || "")));
}

function defaultDatum() {
  const today = new Date();
  if (today.getFullYear() === state.year && today.getMonth() + 1 === state.month) {
    return isoDate(state.year, state.month, today.getDate());
  }
  return isoDate(state.year, state.month, 1);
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
    node.textContent = "";
    node.className = "preview";
    return;
  }
  const delta = provisionDelta(viewState(), draft).delta;
  node.textContent = formatSignedEuro(delta);
  node.className = `preview is-on ${delta > 0 ? "is-up" : delta < 0 ? "is-down" : ""}`;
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
  if (!(el instanceof HTMLInputElement)) return;
  const numeric = el.dataset.field || el.dataset.edit === "monatsbeitrag" || ["monatsbeitrag", "stundenlohn", "ziel_stunden_woche", "ziel_stunden_monat"].includes(el.name);
  if (!numeric || el.type === "date") return;
  if (!el.value.trim()) return;
  const parsed = parseDeNumber(el.value);
  if (parsed == null) return;
  const digits = el.dataset.field === "nettos" ? 0 : 2;
  el.value = formatNum(el.dataset.field === "nettos" ? Math.round(parsed) : parsed, digits);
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
  if (!name) return;
  if (name === "display_name") state.profile.display_name = el.value.slice(0, 80);
  else {
    if (el.value.trim() && parseDeNumber(el.value) == null) return;
    const parsed = parseDeNumber(el.value);
    state.profile[name] = round2(Math.max(0, parsed ?? (name === "stundenlohn" ? DEFAULT_PROFILE.stundenlohn : 0)));
    if (parsed == null && el.value.trim() === "") state.profile[name] = name === "stundenlohn" ? DEFAULT_PROFILE.stundenlohn : 0;
  }
  state.profile = normalizeProfile(state.profile);
  state.profile.id = state.userId;
  markLocal();
  state.engine.queue("profiles", {
    id: state.userId,
    display_name: state.profile.display_name,
    stundenlohn: state.profile.stundenlohn,
    ziel_stunden_woche: state.profile.ziel_stunden_woche,
    ziel_stunden_monat: state.profile.ziel_stunden_monat,
  });
  paintFigures();
}

function renderProfile() {
  const profile = state.profile;
  return `
    <form id="profile-form" class="panel profile-form">
      <h2>Profil</h2>
      <label>Name <input name="display_name" maxlength="80" value="${esc(profile.display_name)}" autocomplete="name"></label>
      <label>Stundenlohn <input name="stundenlohn" inputmode="decimal" value="${esc(formatNum(profile.stundenlohn, 2))}"></label>
      <label>Ziel pro Woche <input name="ziel_stunden_woche" inputmode="decimal" value="${esc(formatNum(profile.ziel_stunden_woche, 0))}"></label>
      <label>Ziel pro Monat <input name="ziel_stunden_monat" inputmode="decimal" value="${esc(formatNum(profile.ziel_stunden_monat, 0))}"></label>
    </form>`;
}

function renderRules() {
  return `
    <article class="rules">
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
