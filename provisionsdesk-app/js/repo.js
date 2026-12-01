import { daysInMonth, isoDate } from "./calc.js";
import { loadJson, saveJson } from "./persist.js";

function rowKey(table, row) {
  if (table === "profiles" || table === "contracts") return row.id;
  if (table === "daily_entries") return `${row.user_id}|${String(row.datum).slice(0, 10)}|${row.gruppe}`;
  if (table === "sick_hours") return `${row.user_id}|${String(row.datum).slice(0, 10)}`;
  throw new Error(table);
}

export function createMemoryRepo(storage, storageKey) {
  const read = () =>
    loadJson(storage, storageKey, { profiles: [], contracts: [], daily_entries: [], sick_hours: [] });
  const write = (db) => saveJson(storage, storageKey, db);
  return {
    async upsert(table, row) {
      const db = read();
      const list = db[table] ?? [];
      const key = rowKey(table, row);
      const index = list.findIndex((item) => rowKey(table, item) === key);
      if (index === -1) list.push(row);
      else list[index] = { ...list[index], ...row };
      db[table] = list;
      write(db);
    },
    async remove(table, row) {
      const db = read();
      const key = rowKey(table, row);
      db[table] = (db[table] ?? []).filter((item) => rowKey(table, item) !== key);
      write(db);
    },
    async loadProfile(userId) {
      return read().profiles.find((row) => row.id === userId) ?? null;
    },
    async loadMonth(userId, year, month) {
      const prefix = `${isoDate(year, month, 1).slice(0, 8)}`;
      const own = (row) => row.user_id === userId && String(row.datum).startsWith(prefix);
      const db = read();
      return {
        contracts: db.contracts.filter(own),
        daily: db.daily_entries.filter(own),
        sick: db.sick_hours.filter(own),
      };
    },
  };
}

const CONFLICT = {
  profiles: "id",
  contracts: "id",
  daily_entries: "user_id,datum,gruppe",
  sick_hours: "user_id,datum",
};

export function createSupabaseRepo(client) {
  return {
    async upsert(table, row) {
      const { error } = await client.from(table).upsert(row, { onConflict: CONFLICT[table] });
      if (error) throw error;
    },
    async remove(table, row) {
      let query = client.from(table).delete();
      if (table === "contracts") query = query.eq("id", row.id);
      else if (table === "daily_entries") query = query.eq("datum", row.datum).eq("gruppe", row.gruppe);
      else if (table === "sick_hours") query = query.eq("datum", row.datum);
      else return;
      const { error } = await query;
      if (error) throw error;
    },
    async loadProfile(userId) {
      const { data, error } = await client.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (error) throw error;
      return data;
    },
    async loadMonth(_userId, year, month) {
      const start = isoDate(year, month, 1);
      const end = isoDate(year, month, daysInMonth(year, month));
      const [contracts, daily, sick] = await Promise.all([
        client.from("contracts").select("*").gte("datum", start).lte("datum", end),
        client.from("daily_entries").select("*").gte("datum", start).lte("datum", end),
        client.from("sick_hours").select("*").gte("datum", start).lte("datum", end),
      ]);
      for (const result of [contracts, daily, sick]) if (result.error) throw result.error;
      return {
        contracts: contracts.data ?? [],
        daily: daily.data ?? [],
        sick: sick.data ?? [],
      };
    },
  };
}
