import assert from "node:assert/strict";
import test from "node:test";
import {
  GROUP_RULES,
  bandAmount,
  calculateMonth,
  freigabeOffen,
  isoWeek,
  missingMonatsbeitrag,
  missingNettos,
  normalizeContract,
  priceContract,
  provisionDelta,
} from "../js/calc.js";
import { readCampaigns, orderGroups } from "../js/campaigns.js";
import { berlinParts, formatJb, formatSignedEuro } from "../js/format.js";

const profile = { stundenlohn: 13.9, ziel_stunden_woche: 35, ziel_stunden_monat: 140 };

function month(extra = {}) {
  return calculateMonth({
    profile,
    year: 2026,
    month: 3,
    contracts: [],
    daily: [],
    sick: [],
    ...extra,
  });
}

test("Staffelgrenzen Bestand, Zahn Kalt und Sterbe Kalt", () => {
  const bestand = [
    [8.999, 0],
    [9, 5],
    [9.999, 5],
    [10, 15],
    [10.9, 15],
    [11, 15],
    [11.001, 20],
  ];
  for (const [jb, euro] of bestand) {
    assert.equal(bandAmount(jb, GROUP_RULES.bestand.tiers, 9), euro, `Bestand ${jb}`);
  }
  const zahn = [
    [8.999, 0],
    [9, 10],
    [9.999, 10],
    [10, 15],
    [11, 15],
    [11.001, 20],
  ];
  for (const [jb, euro] of zahn) {
    assert.equal(bandAmount(jb, GROUP_RULES.zahn_kalt.tiers, 9), euro, `Zahn ${jb}`);
  }
  const sterbe = [
    [9.999, 0],
    [10, 10],
    [10.999, 10],
    [11, 15],
    [12, 15],
    [12.001, 20],
  ];
  for (const [jb, euro] of sterbe) {
    assert.equal(bandAmount(jb, GROUP_RULES.sterbe_kalt.tiers, 10), euro, `Sterbe Kalt ${jb}`);
  }
  assert.equal(bandAmount(null, GROUP_RULES.bestand.tiers), 0);
  assert.notEqual(GROUP_RULES.bestand.tiers, GROUP_RULES.zahn_kalt.tiers);
  assert.notEqual(GROUP_RULES.zahn_kalt.tiers, GROUP_RULES.sterbe_kalt.tiers);
  assert.deepEqual(GROUP_RULES.zahn_kalt.milestones.map((step) => step.label), ["JB 9", "JB 10", "JB 11"]);
  assert.deepEqual(GROUP_RULES.sterbe_kalt.milestones.map((step) => step.label), ["JB 10", "JB 11", "JB 12"]);
  assert.equal(GROUP_RULES.sterbe_kalt.milestones.at(-1).strict, true);
  assert.equal(bandAmount(9, [{ min: 9, max: 10, amount: 7 }]), 7);
  assert.equal(bandAmount(9, GROUP_RULES.bestand.tiers), 5);
});

test("unter JB 9 ist die Provision 0, auch mit erfüllter Quote", () => {
  const result = month({
    daily: [{ datum: "2026-03-02", gruppe: "bestand", nettos: 12, stunden: 1 }],
    contracts: [{ id: "a", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 8 }],
  });
  assert.equal(result.groups.bestand.jb, 8);
  assert.equal(result.groups.bestand.freigabe, false);
  assert.equal(result.groups.bestand.offen, true);
  assert.equal(result.groups.bestand.provision, 0);
  assert.equal(result.provision, 0);
  assert.equal(result.groups.bestand.lines[0].euro, 0);
});

test("ab JB 9 wird die Staffel gezahlt, wenn die Nettos-Quote steht", () => {
  const base = {
    daily: [{ datum: "2026-03-02", gruppe: "bestand", nettos: 12, stunden: 1 }],
  };
  const at = (beitrag) =>
    month({
      ...base,
      contracts: [{ id: "a", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: beitrag }],
    }).groups.bestand;
  assert.equal(at(9).jb, 9);
  assert.equal(at(9).provision, 5);
  assert.equal(at(9).offen, false);
  assert.equal(at(10).jb, 10);
  assert.equal(at(10).provision, 15);
  assert.equal(at(11).jb, 11);
  assert.equal(at(11).provision, 15);
  assert.equal(at(11).milestones.find((step) => step.label === "JB 11").reached, false);
  assert.ok(at(11.02).jb > 11);
  assert.equal(at(11.02).provision, 20);
  assert.equal(at(11.02).milestones.find((step) => step.label === "JB 11").reached, true);
});

test("ohne Nettos-Quote ist die aktuelle Provision 0, Status offen", () => {
  const result = month({
    daily: [{ datum: "2026-03-02", gruppe: "bestand", nettos: 12, stunden: 2 }],
    contracts: [{ id: "a", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 12 }],
  });
  assert.ok(result.groups.bestand.jb > 11);
  assert.equal(result.groups.bestand.nettosProStunde, 6);
  assert.equal(result.groups.bestand.freigabe, false);
  assert.equal(result.groups.bestand.offen, true);
  assert.equal(result.groups.bestand.provision, 0);
  assert.equal(result.groups.bestand.missingNettos, 4);
});

test("Zahn Kalt verlangt 9 Nettos je Stunde, Bestand 8", () => {
  const daily = [
    { datum: "2026-03-02", gruppe: "bestand", nettos: 17, stunden: 2 },
    { datum: "2026-03-02", gruppe: "zahn_kalt", nettos: 17, stunden: 2 },
  ];
  const contracts = [
    { id: "b", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 20 },
    { id: "z", datum: "2026-03-02", gruppe: "zahn_kalt", typ: "kalt", monatsbeitrag: 20 },
  ];
  const result = month({ daily, contracts });
  assert.equal(result.groups.bestand.nettosProStunde, 8.5);
  assert.equal(result.groups.bestand.freigabe, true);
  assert.equal(result.groups.bestand.offen, false);
  assert.equal(result.groups.bestand.provision, 20);
  assert.equal(result.groups.zahn_kalt.freigabe, false);
  assert.equal(result.groups.zahn_kalt.offen, true);
  assert.equal(result.groups.zahn_kalt.provision, 0);
  assert.equal(result.groups.zahn_kalt.missingNettos, 1);
  assert.equal(GROUP_RULES.zahn_kalt.subtitle, "Zahn + Zahn Neu");
  assert.equal(GROUP_RULES.sterbe_kalt.subtitle, "Sterbegeld Kalt + Sterbegeld Kalt Neu");
});

test("Zahn Kalt zahlt 10 € ab JB 9, Sterbe Kalt erst ab JB 10", () => {
  const at = (gruppe, beitrag) =>
    month({
      daily: [{ datum: "2026-03-02", gruppe, nettos: 12, stunden: 1 }],
      contracts: [{ id: "a", datum: "2026-03-02", gruppe, typ: "kalt", monatsbeitrag: beitrag }],
    }).groups[gruppe];

  assert.equal(at("zahn_kalt", 8.99).provision, 0);
  assert.equal(at("zahn_kalt", 8.99).offen, true);
  assert.equal(at("zahn_kalt", 9).provision, 10);
  assert.equal(at("zahn_kalt", 9).offen, false);
  assert.equal(at("zahn_kalt", 9.5).provision, 10);
  assert.equal(at("zahn_kalt", 10).provision, 15);
  assert.equal(at("zahn_kalt", 11).provision, 15);
  assert.equal(at("zahn_kalt", 11).milestones.find((step) => step.label === "JB 11").reached, false);
  assert.equal(at("zahn_kalt", 11.02).provision, 20);
  assert.equal(at("zahn_kalt", 11.02).milestones.find((step) => step.label === "JB 11").reached, true);

  const below = at("sterbe_kalt", 9.5);
  assert.equal(below.jb, 9.5);
  assert.equal(below.provision, 0);
  assert.equal(below.offen, true);
  assert.equal(below.freigabe, false);
  assert.equal(at("sterbe_kalt", 10).provision, 10);
  assert.equal(at("sterbe_kalt", 10).offen, false);
  assert.equal(at("sterbe_kalt", 10.99).jb, 10.99);
  assert.equal(at("sterbe_kalt", 10.99).provision, 10);
  assert.equal(at("sterbe_kalt", 11).provision, 15);
  assert.equal(at("sterbe_kalt", 12).provision, 15);
  assert.equal(at("sterbe_kalt", 12).milestones.find((step) => step.label === "JB 12").reached, false);
  assert.equal(at("sterbe_kalt", 12).milestones.find((step) => step.label === "JB 12").missing, 0.01);
  assert.equal(at("sterbe_kalt", 12.02).provision, 20);
  assert.equal(at("sterbe_kalt", 12.02).milestones.find((step) => step.label === "JB 12").reached, true);

  const quotaMiss = month({
    daily: [{ datum: "2026-03-02", gruppe: "sterbe_kalt", nettos: 12, stunden: 2 }],
    contracts: [{ id: "s", datum: "2026-03-02", gruppe: "sterbe_kalt", typ: "kalt", monatsbeitrag: 13 }],
  }).groups.sterbe_kalt;
  assert.ok(quotaMiss.jb > 12);
  assert.equal(quotaMiss.nettosProStunde, 6);
  assert.equal(quotaMiss.offen, true);
  assert.equal(quotaMiss.provision, 0);
});

test("Delta von JB 10,9 über 11 bewertet alle Verträge neu mit 20 €", () => {
  const contracts = Array.from({ length: 10 }, (_, index) => ({
    id: `c${index}`,
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "cross_sell",
    monatsbeitrag: 10.9,
  }));
  const state = {
    profile,
    year: 2026,
    month: 3,
    daily: [{ datum: "2026-03-04", gruppe: "bestand", nettos: 120, stunden: 15 }],
    sick: [],
    contracts,
  };
  const before = calculateMonth(state);
  assert.equal(before.groups.bestand.jb, 10.9);
  assert.equal(before.groups.bestand.freigabe, true);
  assert.equal(before.groups.bestand.provision, 150);
  assert.equal(before.groups.bestand.milestones.find((step) => step.label === "JB 11").missing, 1.01);

  const delta = provisionDelta(state, {
    id: "neu",
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "cross_sell",
    monatsbeitrag: 20,
  });
  assert.ok(delta.jbAfter > 11);
  assert.equal(delta.jbAfter, 12.9);
  assert.equal(delta.provisionAfter, 220);
  assert.equal(delta.delta, 70);
  assert.notEqual(delta.delta, 15);
  assert.notEqual(delta.delta, 20);
  assert.ok(delta.linesAfter.every((line) => line.euro === 20));
});

test("dieselbe Buchung bleibt 0, solange die Quote fehlt", () => {
  const state = {
    profile,
    year: 2026,
    month: 3,
    daily: [{ datum: "2026-03-04", gruppe: "bestand", nettos: 120, stunden: 20 }],
    contracts: [{ id: "c", datum: "2026-03-04", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 109 }],
    sick: [],
  };
  const delta = provisionDelta(state, {
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "cross_sell",
    monatsbeitrag: 20,
  });
  assert.ok(delta.jbBefore < 11 && delta.jbAfter > 11);
  assert.equal(delta.delta, 0);
});

test("Treue-Bonus im Delta nur wenn der Schnitt nach der Buchung reicht", () => {
  const state = {
    profile,
    year: 2026,
    month: 3,
    daily: [{ datum: "2026-03-04", gruppe: "bestand", nettos: 120, stunden: 15 }],
    sick: [],
    contracts: [
      { id: "s1", datum: "2026-03-04", gruppe: "bestand", typ: "treue", sparte: "sterbe", monatsbeitrag: 54.5 },
      { id: "s2", datum: "2026-03-04", gruppe: "bestand", typ: "treue", sparte: "sterbe", monatsbeitrag: 54.5 },
    ],
  };
  assert.equal(calculateMonth(state).groups.bestand.provision, 30);
  const bonus = provisionDelta(state, {
    id: "s3",
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "treue",
    sparte: "sterbe",
    monatsbeitrag: 20,
  });
  assert.equal(bonus.provisionAfter, 90);
  assert.equal(bonus.delta, 60);
  assert.ok(bonus.linesAfter.every((line) => line.euro === 30));

  const plain = {
    ...state,
    contracts: [
      { id: "u1", datum: "2026-03-04", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 54.5 },
      { id: "u2", datum: "2026-03-04", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 54.5 },
    ],
  };
  const unfall = provisionDelta(plain, {
    id: "u3",
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "treue",
    sparte: "unfall",
    monatsbeitrag: 15,
  });
  assert.equal(unfall.provisionAfter, 60);
  assert.equal(unfall.linesAfter.find((line) => line.id === "u3").euro, 20);
});

test("Treue-Grenzen und kein Bonus unter oder bei JB 11, keiner in Kalt-Gruppen", () => {
  const rules = GROUP_RULES.bestand;
  const at = (jb, extra) => priceContract({ typ: "treue", sparte: "sterbe", monatsbeitrag: 40 }, rules, { jb, ...extra });
  assert.equal(at(11, { sterbeAvg: 40 }), 15);
  assert.equal(at(11.01, { sterbeAvg: 30 }), 30);
  assert.equal(at(11.01, { sterbeAvg: 29.99 }), 20);
  assert.equal(
    priceContract({ typ: "treue", sparte: "unfall" }, rules, { jb: 12, unfallAvg: 15 }),
    20,
  );
  assert.equal(
    priceContract({ typ: "treue", sparte: "unfall" }, rules, { jb: 12, unfallAvg: 15.01 }),
    30,
  );
  assert.equal(
    priceContract({ typ: "treue", sparte: "sterbe" }, GROUP_RULES.zahn_kalt, { jb: 12, sterbeAvg: 80 }),
    20,
  );
  assert.equal(normalizeContract({ gruppe: "sterbe_kalt", typ: "treue", sparte: "sterbe", monatsbeitrag: 40 }).typ, "kalt");
  assert.equal(normalizeContract({ gruppe: "zahn_kalt", typ: "treue", sparte: "unfall" }).sparte, null);
});

test("Gruppen bleiben getrennt, Lead zahlt 5 € erst über JB 60", () => {
  const result = month({
    daily: [
      { datum: "2026-03-02", gruppe: "lead", nettos: 2, stunden: 1 },
      { datum: "2026-03-02", gruppe: "bestand", nettos: 8, stunden: 1 },
    ],
    contracts: [
      { id: "l", datum: "2026-03-02", gruppe: "lead", typ: "lead", monatsbeitrag: 10 },
      { id: "b", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 8 },
    ],
  });
  assert.equal(result.groups.lead.jb, 60);
  assert.equal(result.groups.lead.provision, 0);
  assert.equal(result.groups.lead.offen, false);
  assert.equal(result.groups.bestand.sumBeitraege, 8);
  assert.equal(result.groups.bestand.jb, 12);
  assert.equal(result.groups.bestand.provision, 20);

  const over = month({
    daily: [{ datum: "2026-03-02", gruppe: "lead", nettos: 2, stunden: 1 }],
    contracts: [
      { id: "l1", datum: "2026-03-02", gruppe: "lead", typ: "lead", monatsbeitrag: 10 },
      { id: "l2", datum: "2026-03-02", gruppe: "lead", typ: "lead", monatsbeitrag: 0.02 },
    ],
  });
  assert.ok(over.groups.lead.jb > 60);
  assert.equal(over.groups.lead.provision, 10);
  assert.equal(over.groups.lead.freigabe, true);

  const low = month({
    daily: [{ datum: "2026-03-02", gruppe: "lead", nettos: 1, stunden: 1 }],
    contracts: [{ id: "l", datum: "2026-03-02", gruppe: "lead", typ: "lead", monatsbeitrag: 0.5 }],
  });
  assert.ok(low.groups.lead.jb < 9);
  assert.equal(low.groups.lead.provision, 0);
  assert.equal(low.groups.lead.offen, true);
  assert.equal(freigabeOffen(GROUP_RULES.lead, { jb: 40, nettos: 2, stunden: 1, vertraege: 1 }), false);
});

test("Krankheitsstunden zählen nur als bezahlte Stunden", () => {
  const result = month({
    daily: [{ datum: "2026-03-02", gruppe: "bestand", nettos: 8, stunden: 2 }],
    sick: [{ datum: "2026-03-02", stunden: 6 }],
    contracts: [{ id: "b", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 8 }],
  });
  assert.equal(result.groups.bestand.stunden, 2);
  assert.equal(result.groups.bestand.nettosProStunde, 4);
  assert.equal(result.groups.bestand.jb, 12);
  assert.equal(result.sickHours, 6);
  assert.equal(result.paidHours, 8);
  assert.equal(result.stundenBrutto, 111.2);
  assert.equal(result.provision, 0);
  const week = result.weeks.find((entry) => entry.week === isoWeek(2026, 3, 2).week);
  assert.equal(week.paidHours, 8);
  assert.equal(week.sickHours, 6);
  assert.equal(isoWeek(2026, 1, 1).week, 1);
  assert.equal(isoWeek(2026, 3, 2).week, 10);
  assert.equal(result.netto, undefined);
  assert.equal(result.provisionMoeglich, undefined);
  assert.equal(result.provisionGesichert, undefined);
});

test("Stunden-Brutto ist nur Stunden mal Lohn, Provision bleibt daneben", () => {
  const result = month({
    daily: [{ datum: "2026-03-02", gruppe: "bestand", nettos: 80, stunden: 10 }],
    contracts: [{ id: "b", datum: "2026-03-02", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: 80 }],
  });
  assert.equal(result.paidHours, 10);
  assert.equal(result.stundenBrutto, 139);
  assert.ok(result.groups.bestand.jb > 11);
  assert.equal(result.groups.bestand.provision, 20);
  assert.notEqual(result.stundenBrutto, 159);
});

test("Beitrag bis zum Meilenstein und fehlende Nettos", () => {
  assert.equal(missingMonatsbeitrag(109, 120, 9, false), 0);
  assert.equal(missingMonatsbeitrag(109, 120, 10, false), 0);
  assert.equal(missingMonatsbeitrag(109, 120, 11, true), 1.01);
  assert.equal(missingMonatsbeitrag(11, 12, 11, true), 0.01);
  assert.equal(missingMonatsbeitrag(8.5, 12, 9, false), 0.5);
  assert.equal(missingMonatsbeitrag(0, 0, 9, false), null);
  assert.equal(missingNettos(120, 15, 8), 0);
  assert.equal(missingNettos(7, 1, 8), 1);
  assert.equal(missingNettos(0, 0, 8), null);
  assert.equal(formatJb(10.9), "10,9 JB POS");
  assert.equal(formatJb(10.9).includes("%"), false);
  assert.equal(formatSignedEuro(70).replace(/\s/g, " "), "+ 70,00 €");
  assert.equal(formatSignedEuro(-10).replace(/\s/g, " "), "− 10,00 €");
});

test("Profil ohne Name und ohne Onboarding rechnet den geladenen Dezember", () => {
  const campaigns = readCampaigns({
    onboarded: false,
    vorname: "",
    nachname: "",
    main_group: null,
    main_groups: [],
    selected_groups: ["lead", "bestand", "zahn_kalt", "sterbe_kalt"],
  });
  assert.equal(campaigns.onboarded, false);
  assert.deepEqual(orderGroups(campaigns.selected_groups, campaigns.main_groups), ["bestand", "zahn_kalt", "sterbe_kalt", "lead"]);
  const result = calculateMonth({
    profile: { stundenlohn: "13.90", ...campaigns },
    year: 2026,
    month: 12,
    contracts: [{ datum: "2026-12-01", gruppe: "bestand", typ: "cross_sell", monatsbeitrag: "29.00" }],
    daily: [{ datum: "2026-12-01", gruppe: "bestand", nettos: "20", stunden: "6.00" }],
    sick: [],
  });
  assert.equal(result.groups.bestand.nettos, 20);
  assert.equal(result.groups.bestand.stunden, 6);
  assert.ok(Math.abs(result.groups.bestand.jb - 17.4) < 1e-9);
  assert.equal(result.groups.bestand.freigabe, false);
  assert.equal(result.groups.bestand.provision, 0);
  assert.equal(result.provision, 0);
  assert.equal(result.paidHours, 6);
  assert.equal(result.stundenBrutto, 83.4);
  const berlin = berlinParts(new Date("2026-12-01T23:30:00Z"));
  assert.equal(berlin.year, 2026);
  assert.equal(berlin.month, 12);
  assert.equal(berlin.day, 2);
});
