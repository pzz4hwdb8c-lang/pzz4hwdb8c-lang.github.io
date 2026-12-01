import assert from "node:assert/strict";
import test from "node:test";
import {
  SyncEngine,
  loadJson,
  memoryStorage,
  mergeProfile,
  mergeRows,
  outboxKey,
  snapshotKey,
} from "../js/persist.js";

function keyOfContract(row) {
  return `contract:${row.id}`;
}

test("lokale Änderung liegt vor dem Senden im Speicher und übersteht einen neuen Start", async () => {
  const storage = memoryStorage();
  const calls = [];
  const repo = {
    async upsert(table, row) {
      calls.push(row);
    },
    async remove() {},
  };
  const engine = new SyncEngine({ userId: "u1", storage, repo, debounceMs: 5000, onStatus() {} });
  engine.queue("contracts", {
    id: "c1",
    user_id: "u1",
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "cross_sell",
    sparte: null,
    kampagne: "Cross-Sell",
    monatsbeitrag: 20,
    synced: true,
  });
  assert.equal(engine.status().text, "Speichert…");
  assert.equal(loadJson(storage, outboxKey("u1"), []).length, 1);
  assert.equal(calls.length, 0);

  engine.queue("contracts", {
    id: "c1",
    user_id: "u1",
    datum: "2026-03-04",
    gruppe: "bestand",
    typ: "cross_sell",
    sparte: null,
    kampagne: "Cross-Sell",
    monatsbeitrag: 32,
  });
  assert.equal(engine.outbox.length, 1);
  assert.equal(engine.outbox[0].row.monatsbeitrag, 32);
  assert.equal(engine.outbox[0].row.synced, undefined);

  const restarted = new SyncEngine({ userId: "u1", storage, repo, debounceMs: 5000, onStatus() {} });
  assert.equal(restarted.outbox[0].row.monatsbeitrag, 32);
  await restarted.flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].monatsbeitrag, 32);
  assert.equal(restarted.status().text, "Gespeichert");
  assert.equal(restarted.outbox.length, 0);
});

test("fehlgeschlagener Schreibversuch bleibt liegen und wird nachgeholt", async () => {
  const storage = memoryStorage();
  let fail = true;
  const repo = {
    async upsert() {
      if (fail) throw new Error("network");
    },
    async remove() {},
  };
  const engine = new SyncEngine({ userId: "u1", storage, repo, debounceMs: 5000, onStatus() {} });
  engine.queue("profiles", { id: "u1", display_name: "Ada", stundenlohn: 13.9, ziel_stunden_woche: 35, ziel_stunden_monat: 140 });
  await engine.flush();
  assert.equal(engine.status().text, "Offline – wird nachgeholt");
  assert.equal(engine.outbox.length, 1);
  fail = false;
  await engine.flush();
  assert.equal(engine.status().text, "Gespeichert");
  assert.equal(engine.outbox.length, 0);
});

test("Zusammenführen: ungesendet gewinnt, Löschung kommt nicht zurück", () => {
  const outbox = [
    { id: "contract:lokal", op: "upsert", row: { id: "lokal", monatsbeitrag: 20 } },
    { id: "contract:weg", op: "delete" },
  ];
  const merged = mergeRows(
    [
      { id: "server", monatsbeitrag: 5 },
      { id: "weg", monatsbeitrag: 9 },
      { id: "lokal", monatsbeitrag: 1 },
    ],
    [
      { id: "lokal", monatsbeitrag: 20 },
      { id: "nur-lokal", monatsbeitrag: 4 },
    ],
    outbox,
    keyOfContract,
  );
  const ids = merged.map((row) => row.id).sort();
  assert.deepEqual(ids, ["lokal", "server"]);
  assert.equal(merged.find((row) => row.id === "lokal").monatsbeitrag, 20);
  const withOrphan = mergeRows([], [], [{ id: "contract:neu", op: "upsert", row: { id: "neu", monatsbeitrag: 12 } }], keyOfContract);
  assert.equal(withOrphan[0].monatsbeitrag, 12);
  assert.equal(mergeProfile({ display_name: "Server" }, { display_name: "Lokal" }, [{ id: "profile", op: "upsert" }]).display_name, "Lokal");
  assert.equal(mergeProfile({ display_name: "Server" }, { display_name: "Lokal" }, []).display_name, "Server");
  assert.equal(snapshotKey("u1").includes("u1"), true);
});
