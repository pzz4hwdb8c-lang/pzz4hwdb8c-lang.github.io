export function parseDeNumber(raw) {
  if (raw == null) return null;
  let text = String(raw).trim().replace(/\s/g, "").replace(/€/g, "");
  if (!text || text === "-" || text === "," || text === ".") return null;
  if (text.includes(",") && text.includes(".")) text = text.replace(/\./g, "").replace(",", ".");
  else if (text.includes(",")) text = text.replace(",", ".");
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

export function formatNum(value, digits = 1) {
  if (value == null || !Number.isFinite(Number(value))) return "–";
  return new Intl.NumberFormat("de-DE", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function formatEuro(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "–";
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(number);
}

export function formatSignedEuro(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "–";
  const amount = formatEuro(Math.abs(number));
  if (number > 0) return `+ ${amount}`;
  if (number < 0) return `− ${amount}`;
  return formatEuro(0);
}

export function formatJb(value) {
  if (value == null || !Number.isFinite(value)) return "– JB POS";
  return `${formatNum(value, 1)} JB POS`;
}

export function formatHours(value) {
  if (value == null || !Number.isFinite(Number(value))) return "–";
  return `${formatNum(value, 2)} h`;
}

export function berlinParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type) => Number(parts.find((part) => part.type === type)?.value);
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

export function monthLabel(year, month) {
  const date = new Date(Date.UTC(year, month - 1, 1));
  const label = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function dayLabel(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", timeZone: "UTC" }).format(date);
}

export function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}
