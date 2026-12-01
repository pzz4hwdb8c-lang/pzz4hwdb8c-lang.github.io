/**
 * Provision und Stunden-Brutto. Reine Funktionen.
 *
 * Staffeln stehen je Gruppe in GROUP_RULES. Dieselbe Grenzregel überall:
 * die gemeinsame Grenze gehört zur höheren Staffel, die oberste Stufe
 * beginnt erst darüber. Der letzte Meilenstein gilt deshalb erst knapp
 * über seinem Ziel.
 *
 * Bestand, Euro je Vertrag: < 9 → 0, 9 ≤ JB < 10 → 5, 10 ≤ JB ≤ 11 → 15, > 11 → 20.
 * Zahn Kalt: < 9 → 0, 9 ≤ JB < 10 → 10, 10 ≤ JB ≤ 11 → 15, > 11 → 20.
 * Sterbe Kalt: < 10 → 0, 10 ≤ JB < 11 → 10, 11 ≤ JB ≤ 12 → 15, > 12 → 20.
 *
 * Aktuelle Provision ist 0 ohne Freigabe und unter der ersten Stufe der Gruppe.
 * „Offen“ nur bei verfehlter Nettos-Quote oder JB unter dieser ersten Stufe.
 */

export const GROUP_ORDER = ["bestand", "zahn_kalt", "sterbe_kalt", "lead"];

function bestandTiers() {
  return [
    { min: 9, max: 10, amount: 5 },
    { min: 10, max: 11, inclusive: true, amount: 15 },
    { above: 11, amount: 20 },
  ];
}

function zahnTiers() {
  return [
    { min: 9, max: 10, amount: 10 },
    { min: 10, max: 11, inclusive: true, amount: 15 },
    { above: 11, amount: 20 },
  ];
}

function sterbeKaltTiers() {
  return [
    { min: 10, max: 11, amount: 10 },
    { min: 11, max: 12, inclusive: true, amount: 15 },
    { above: 12, amount: 20 },
  ];
}

function milestones(steps) {
  return steps.map((target, index) => ({
    label: `JB ${target}`,
    target,
    strict: index === steps.length - 1,
  }));
}

export const GROUP_RULES = {
  bestand: {
    id: "bestand",
    label: "Bestand",
    subtitle: "Sterbegeld Bestand + Unfall",
    nettosPerHour: 8,
    minJbForPay: 9,
    jbOver: null,
    flatPerContract: null,
    tiers: bestandTiers(),
    allowTreue: true,
    milestones: milestones([9, 10, 11]),
  },
  zahn_kalt: {
    id: "zahn_kalt",
    label: "Zahn Kalt",
    subtitle: "Zahn + Zahn Neu",
    nettosPerHour: 9,
    minJbForPay: 9,
    jbOver: null,
    flatPerContract: null,
    tiers: zahnTiers(),
    allowTreue: false,
    milestones: milestones([9, 10, 11]),
  },
  sterbe_kalt: {
    id: "sterbe_kalt",
    label: "Sterbe Kalt",
    subtitle: "Sterbegeld Kalt + Sterbegeld Kalt Neu",
    nettosPerHour: 9,
    minJbForPay: 10,
    jbOver: null,
    flatPerContract: null,
    tiers: sterbeKaltTiers(),
    allowTreue: false,
    milestones: milestones([10, 11, 12]),
  },
  lead: {
    id: "lead",
    label: "Lead (L2T)",
    subtitle: "L2T",
    nettosPerHour: null,
    minJbForPay: 9,
    jbOver: 60,
    flatPerContract: 5,
    tiers: [],
    allowTreue: false,
    milestones: [{ label: "JB 60", target: 60, strict: true }],
  },
};

export const DEFAULT_PROFILE = {
  display_name: "",
  stundenlohn: 13.9,
  ziel_stunden_woche: 35,
  ziel_stunden_monat: 140,
};

export function round2(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundUpCents(value) {
  if (!(value > 0)) return 0;
  return Math.ceil(Number((value * 100).toFixed(6))) / 100;
}

export function pad2(value) {
  return String(value).padStart(2, "0");
}

export function isoDate(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthKey(year, month) {
  return `${year}-${pad2(month)}`;
}

export function isoWeek(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const weekYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
  return { week, weekYear };
}

export function normalizeProfile(input) {
  const src = input ?? {};
  return {
    id: src.id ?? null,
    display_name: String(src.display_name ?? "").slice(0, 80),
    stundenlohn: nonNeg(src.stundenlohn, DEFAULT_PROFILE.stundenlohn),
    ziel_stunden_woche: nonNeg(src.ziel_stunden_woche, DEFAULT_PROFILE.ziel_stunden_woche),
    ziel_stunden_monat: nonNeg(src.ziel_stunden_monat, DEFAULT_PROFILE.ziel_stunden_monat),
  };
}

export function defaultKampagne(gruppe, typ) {
  if (gruppe === "lead") return "L2T";
  if (typ === "treue") return "Treue";
  if (typ === "cross_sell") return "Cross-Sell";
  if (gruppe === "zahn_kalt") return "Zahn Kalt";
  if (gruppe === "sterbe_kalt") return "Sterbe Kalt";
  return "";
}

export function normalizeContract(input) {
  const gruppe = GROUP_ORDER.includes(input?.gruppe) ? input.gruppe : "bestand";
  let typ = input?.typ;
  let sparte = input?.sparte || null;
  if (gruppe === "lead") {
    typ = "lead";
    sparte = null;
  } else if (gruppe === "zahn_kalt" || gruppe === "sterbe_kalt") {
    typ = "kalt";
    sparte = null;
  } else {
    typ = typ === "cross_sell" ? "cross_sell" : "treue";
    sparte = typ === "treue" && sparte === "unfall" ? "unfall" : typ === "treue" ? "sterbe" : null;
  }
  return {
    id: input?.id,
    user_id: input?.user_id,
    datum: normalizeDate(input?.datum),
    gruppe,
    typ,
    sparte,
    kampagne: String(input?.kampagne ?? "").slice(0, 80),
    monatsbeitrag: round2(nonNeg(input?.monatsbeitrag, 0)),
    created_at: input?.created_at || input?.insertedAt || null,
  };
}

export function jbPos(sumMonatsbeitrag, nettos) {
  if (!Number.isFinite(sumMonatsbeitrag) || !Number.isFinite(nettos) || nettos <= 0) return null;
  return (sumMonatsbeitrag * 12) / nettos;
}

export function nettosProStunde(nettos, stunden) {
  if (!Number.isFinite(stunden) || stunden <= 0) return null;
  return nettos / stunden;
}

function rateAtLeast(value, threshold) {
  return value != null && (value > threshold || Math.abs(value - threshold) < 1e-9);
}

/** Euro der JB-Staffel. `tiers` kommt aus der Gruppe und ist austauschbar. */
export function bandAmount(jb, tiers, minJb = 9) {
  if (jb == null || !Number.isFinite(jb) || jb < minJb) return 0;
  for (const band of tiers ?? []) {
    if (band.above != null) {
      if (jb > band.above) return band.amount;
      continue;
    }
    const minOk = jb >= band.min;
    const maxOk = band.inclusive ? jb <= band.max : jb < band.max;
    if (minOk && maxOk) return band.amount;
  }
  return 0;
}

export function freigabeMet(rules, { jb, nettos, stunden }) {
  if (jb == null || !(jb >= rules.minJbForPay)) return false;
  if (rules.jbOver != null) return jb > rules.jbOver;
  if (rules.nettosPerHour == null) return true;
  return rateAtLeast(nettosProStunde(nettos, stunden), rules.nettosPerHour);
}

/** „Offen“ nur bei verfehlter Nettos-Quote oder JB unter der ersten Stufe der Gruppe. */
export function freigabeOffen(rules, { jb, nettos, stunden, vertraege = 0 }) {
  const activity = nettos > 0 || stunden > 0 || vertraege > 0;
  if (!activity) return false;
  const jbUnder = jb != null && jb < rules.minJbForPay;
  if (rules.nettosPerHour == null) return jbUnder;
  const quotaMet = rateAtLeast(nettosProStunde(nettos, stunden), rules.nettosPerHour);
  return jbUnder || !quotaMet;
}

export function priceContract(contract, rules, context) {
  if (jbBlocked(context.jb, rules)) return 0;
  if (rules.flatPerContract != null) {
    return context.jb > rules.jbOver ? rules.flatPerContract : 0;
  }
  const tier = bandAmount(context.jb, rules.tiers, rules.minJbForPay);
  if (!rules.allowTreue || contract.typ !== "treue" || !(context.jb > 11)) return tier;
  if (contract.sparte === "sterbe" && context.sterbeAvg != null && context.sterbeAvg >= 30) return 30;
  if (contract.sparte === "unfall" && context.unfallAvg != null && context.unfallAvg > 15) return 30;
  return tier;
}

function jbBlocked(jb, rules) {
  return jb == null || !Number.isFinite(jb) || jb < rules.minJbForPay;
}

export function missingMonatsbeitrag(sum, nettos, target, strict = false) {
  if (!(Number(nettos) > 0) || !Number.isFinite(target)) return null;
  const needed = (target * nettos) / 12;
  const current = Number(sum) || 0;
  if (!strict) {
    if (current >= needed - 1e-9) return 0;
    return roundUpCents(needed - current);
  }
  if (current > needed + 1e-9) return 0;
  return roundUpCents(Math.max(0, needed - current) + 0.01);
}

export function missingNettos(nettos, stunden, rate) {
  if (rate == null || !(Number(stunden) > 0)) return null;
  const raw = rate * stunden;
  const nearest = Math.round(raw);
  const needed = Math.abs(raw - nearest) < 1e-8 ? nearest : Math.ceil(raw);
  return Math.max(0, needed - (Number(nettos) || 0));
}

function average(values) {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function calculateMonth({ profile, contracts = [], daily = [], sick = [], year, month }) {
  const person = normalizeProfile(profile);
  const groups = {};
  for (const id of GROUP_ORDER) groups[id] = emptyGroup();
  const perDay = new Map();
  const prefix = `${year}-${pad2(month)}-`;
  const inMonth = (datum) => String(datum || "").startsWith(prefix);

  const ensureDay = (datum) => {
    if (!perDay.has(datum)) {
      const byGroup = {};
      for (const id of GROUP_ORDER) byGroup[id] = { nettos: 0, stunden: 0 };
      perDay.set(datum, { datum, sickHours: 0, paidHours: 0, byGroup });
    }
    return perDay.get(datum);
  };

  for (const entry of daily) {
    if (!inMonth(entry.datum) || !groups[entry.gruppe]) continue;
    const nettos = Math.max(0, Math.round(Number(entry.nettos) || 0));
    const stunden = round2(nonNeg(entry.stunden, 0));
    groups[entry.gruppe].nettos += nettos;
    groups[entry.gruppe].stunden = round2(groups[entry.gruppe].stunden + stunden);
    const day = ensureDay(entry.datum);
    day.byGroup[entry.gruppe].nettos += nettos;
    day.byGroup[entry.gruppe].stunden = round2(day.byGroup[entry.gruppe].stunden + stunden);
  }

  for (const entry of sick) {
    if (!inMonth(entry.datum)) continue;
    const stunden = round2(nonNeg(entry.stunden, 0));
    const day = ensureDay(entry.datum);
    day.sickHours = round2(day.sickHours + stunden);
  }

  const normalized = contracts.filter((contract) => inMonth(contract.datum)).map(normalizeContract);
  for (const contract of normalized) {
    const group = groups[contract.gruppe];
    group.sumBeitraege = round2(group.sumBeitraege + contract.monatsbeitrag);
    group.vertraege += 1;
    group.contracts.push(contract);
  }

  for (const id of GROUP_ORDER) {
    const rules = GROUP_RULES[id];
    const group = groups[id];
    group.jb = jbPos(group.sumBeitraege, group.nettos);
    group.nettosProStunde = nettosProStunde(group.nettos, group.stunden);
    group.sterbeAvg = average(
      group.contracts.filter((contract) => contract.typ === "treue" && contract.sparte === "sterbe").map((contract) => contract.monatsbeitrag),
    );
    group.unfallAvg = average(
      group.contracts.filter((contract) => contract.typ === "treue" && contract.sparte === "unfall").map((contract) => contract.monatsbeitrag),
    );
    const context = { jb: group.jb, sterbeAvg: group.sterbeAvg, unfallAvg: group.unfallAvg };
    group.freigabe = freigabeMet(rules, group);
    group.offen = freigabeOffen(rules, group);
    group.staffel = rules.flatPerContract != null ? priceContract({ typ: "lead" }, rules, context) : bandAmount(group.jb, rules.tiers, rules.minJbForPay);
    if (!group.freigabe || jbBlocked(group.jb, rules)) {
      group.provision = 0;
      group.lines = group.contracts.map((contract) => ({ id: contract.id, euro: 0 }));
    } else {
      group.lines = group.contracts.map((contract) => ({
        id: contract.id,
        euro: priceContract(contract, rules, context),
      }));
      group.provision = round2(group.lines.reduce((sum, line) => sum + line.euro, 0));
    }
    group.milestones = rules.milestones.map((milestone) => ({
      label: milestone.label,
      target: milestone.target,
      reached: group.jb != null && (milestone.strict ? group.jb > milestone.target : group.jb >= milestone.target),
      missing: missingMonatsbeitrag(group.sumBeitraege, group.nettos, milestone.target, milestone.strict),
    }));
    group.missingNettos = missingNettos(group.nettos, group.stunden, rules.nettosPerHour);
    group.nettosZiel = rules.nettosPerHour;
  }

  let campaignHours = 0;
  let sickHours = 0;
  for (const day of perDay.values()) {
    const campaign = GROUP_ORDER.reduce((sum, id) => sum + day.byGroup[id].stunden, 0);
    day.paidHours = round2(campaign + day.sickHours);
    campaignHours += campaign;
    sickHours += day.sickHours;
  }
  campaignHours = round2(campaignHours);
  sickHours = round2(sickHours);
  const paidHours = round2(campaignHours + sickHours);
  const paidByDay = new Map();
  const sickByDay = new Map();
  for (const day of perDay.values()) {
    paidByDay.set(day.datum, day.paidHours);
    sickByDay.set(day.datum, day.sickHours);
  }

  const provision = round2(GROUP_ORDER.reduce((sum, id) => sum + groups[id].provision, 0));
  return {
    year,
    month,
    groups,
    provision,
    campaignHours,
    sickHours,
    paidHours,
    stundenBrutto: round2(paidHours * person.stundenlohn),
    weeks: weeksOfMonth(year, month, paidByDay, sickByDay, person.ziel_stunden_woche),
    days: [...perDay.values()].sort((a, b) => a.datum.localeCompare(b.datum)),
  };
}

export function provisionDelta(state, draft) {
  const before = calculateMonth(state);
  const contract = normalizeContract(draft);
  const after = calculateMonth({ ...state, contracts: [...(state.contracts ?? []), contract] });
  const id = contract.gruppe;
  return {
    delta: round2(after.provision - before.provision),
    groupDelta: round2(after.groups[id].provision - before.groups[id].provision),
    before: before.provision,
    after: after.provision,
    jbBefore: before.groups[id].jb,
    jbAfter: after.groups[id].jb,
    provisionBefore: before.groups[id].provision,
    provisionAfter: after.groups[id].provision,
    linesAfter: after.groups[id].lines,
  };
}

export function weeksOfMonth(year, month, paidByDay, sickByDay, targetWeek) {
  const total = daysInMonth(year, month);
  const buckets = new Map();
  for (let day = 1; day <= total; day += 1) {
    const datum = isoDate(year, month, day);
    const { week, weekYear } = isoWeek(year, month, day);
    const key = `${weekYear}-W${pad2(week)}`;
    if (!buckets.has(key)) buckets.set(key, { key, week, weekYear, days: 0, paidHours: 0, sickHours: 0, target: targetWeek });
    const bucket = buckets.get(key);
    bucket.days += 1;
    bucket.paidHours += paidByDay.get(datum) || 0;
    bucket.sickHours += sickByDay.get(datum) || 0;
  }
  return [...buckets.values()].map((bucket) => ({
    ...bucket,
    paidHours: round2(bucket.paidHours),
    sickHours: round2(bucket.sickHours),
    partial: bucket.days < 7,
  }));
}

function emptyGroup() {
  return {
    nettos: 0,
    stunden: 0,
    nettosProStunde: null,
    sumBeitraege: 0,
    vertraege: 0,
    contracts: [],
    jb: null,
    freigabe: false,
    offen: false,
    staffel: 0,
    provision: 0,
    lines: [],
    milestones: [],
    missingNettos: null,
    nettosZiel: null,
    sterbeAvg: null,
    unfallAvg: null,
  };
}

function nonNeg(value, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return fallback;
  return number;
}

function normalizeDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ""));
  return match ? `${match[1]}-${match[2]}-${match[3]}` : "";
}
