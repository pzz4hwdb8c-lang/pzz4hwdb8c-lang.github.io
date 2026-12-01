/** Autosave-Warteschlange. Schreibt synchron in den Speicher, sendet entprellt. */

export function snapshotKey(userId) {
  return `provisionsdesk.snapshot.v1.${userId}`;
}

export function outboxKey(userId) {
  return `provisionsdesk.outbox.v1.${userId}`;
}

export function recordKey(table, row) {
  if (table === "profiles") return "profile";
  if (table === "contracts") return `contract:${row.id}`;
  if (table === "daily_entries") return `daily:${row.datum}:${row.gruppe}`;
  if (table === "sick_hours") return `sick:${row.datum}`;
  throw new Error(`Unbekannte Tabelle: ${table}`);
}

export function loadJson(storage, key, fallback) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJson(storage, key, value) {
  storage.setItem(key, JSON.stringify(value));
}

export function enqueue(outbox, item) {
  return [...outbox.filter((entry) => entry.id !== item.id), item];
}

/**
 * Serverstand plus lokale Warteschlange.
 * Ungesendete Änderungen gewinnen. Löschungen kommen nicht zurück.
 * Lokale Zeilen ohne Warteschlangeneintrag weichen dem Server.
 */
export function mergeRows(serverRows, localRows, outbox, keyOf) {
  const local = new Map((localRows ?? []).map((row) => [keyOf(row), row]));
  const server = new Map((serverRows ?? []).map((row) => [keyOf(row), row]));
  const keys = new Set([...local.keys(), ...server.keys()]);
  for (const entry of outbox ?? []) {
    if (entry.op === "upsert") keys.add(entry.id);
  }
  const result = [];
  for (const key of keys) {
    const pending = (outbox ?? []).find((entry) => entry.id === key);
    if (pending?.op === "delete") continue;
    if (pending?.op === "upsert") {
      result.push(local.get(key) ?? pending.row);
      continue;
    }
    if (server.has(key)) result.push(server.get(key));
  }
  return result;
}

export function mergeProfile(serverProfile, localProfile, outbox) {
  const pending = outbox.find((entry) => entry.id === "profile");
  if (pending?.op === "upsert") return localProfile ?? pending.row;
  return serverProfile ?? localProfile ?? null;
}

const CLIENT_FIELDS = new Set(["synced"]);

export function payloadOf(table, row) {
  const columns = {
    profiles: [
      "id",
      "display_name",
      "stundenlohn",
      "steuerklasse",
      "kinderfreibetraege",
      "kirchensteuer",
      "kirchensteuer_satz",
      "kv_gesamtsatz",
      "bundesland",
      "geburtsdatum",
      "ziel_stunden_woche",
      "ziel_stunden_monat",
    ],
    contracts: ["id", "user_id", "datum", "gruppe", "typ", "sparte", "kampagne", "monatsbeitrag", "created_at"],
    daily_entries: ["user_id", "datum", "gruppe", "nettos", "stunden"],
    sick_hours: ["user_id", "datum", "stunden"],
  };
  const out = {};
  for (const key of columns[table]) {
    if (CLIENT_FIELDS.has(key)) continue;
    let value = row[key];
    if (value === "" && key === "sparte") value = null;
    if ((value === undefined || value === null || value === "") && key === "created_at") continue;
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function isOnline() {
  if (typeof navigator === "undefined" || navigator.onLine == null) return true;
  return navigator.onLine !== false;
}

export class SyncEngine {
  constructor({ userId, storage, repo, debounceMs = 400, onStatus = () => {} }) {
    this.userId = userId;
    this.storage = storage;
    this.repo = repo;
    this.debounceMs = debounceMs;
    this.onStatus = onStatus;
    this.outbox = loadJson(storage, outboxKey(userId), []);
    this.timer = null;
    this.flushing = false;
    this.lastError = null;
    this.tail = Promise.resolve();
    this.phase = this.outbox.length ? "offline" : "saved";
  }

  status() {
    if (this.phase === "saving" || (this.phase === "pending" && this.outbox.length)) {
      return { text: "Speichert…", pending: this.outbox.length, error: this.lastError };
    }
    if (this.outbox.length) {
      return { text: "Offline – wird nachgeholt", pending: this.outbox.length, error: this.lastError };
    }
    return { text: "Gespeichert", pending: 0, error: null };
  }

  emit() {
    this.onStatus(this.status());
  }

  queue(table, row, op = "upsert", options = {}) {
    const item = {
      id: recordKey(table, row),
      op,
      table,
      row: payloadOf(table, row),
      queuedAt: new Date().toISOString(),
    };
    this.outbox = enqueue(this.outbox, item);
    saveJson(this.storage, outboxKey(this.userId), this.outbox);
    this.phase = "pending";
    this.emit();
    if (options.immediate) return this.flush();
    this.schedule();
    return item;
  }

  schedule() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.debounceMs);
  }

  flush() {
    const run = this.tail.then(() => this.#flush());
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  async #flush() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (!this.outbox.length) {
      this.phase = "saved";
      this.lastError = null;
      this.emit();
      return { ok: true, failed: 0 };
    }
    if (!isOnline()) {
      this.phase = "offline";
      this.lastError = new Error("offline");
      this.emit();
      return { ok: false, failed: this.outbox.length };
    }
    this.phase = "saving";
    this.flushing = true;
    this.emit();
    const batch = this.outbox.slice();
    const failed = new Set();
    for (const item of batch) {
      const current = this.outbox.find((entry) => entry.id === item.id);
      if (!current || current.queuedAt !== item.queuedAt) continue;
      try {
        if (item.op === "delete") await this.repo.remove(item.table, item.row);
        else await this.repo.upsert(item.table, item.row);
      } catch (error) {
        failed.add(item.id);
        this.lastError = error;
      }
    }
    this.outbox = this.outbox.filter((entry) => {
      const sent = batch.find((item) => item.id === entry.id && item.queuedAt === entry.queuedAt);
      if (!sent) return true;
      return failed.has(entry.id);
    });
    saveJson(this.storage, outboxKey(this.userId), this.outbox);
    this.flushing = false;
    this.phase = this.outbox.length ? "offline" : "saved";
    if (!this.outbox.length) this.lastError = null;
    this.emit();
    return { ok: failed.size === 0, failed: failed.size };
  }
}

export function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}
