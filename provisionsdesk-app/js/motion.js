/** Zahlen, Striche und Ebenen. Keine Fachlogik. */

import { formatEuro, formatHours, formatJb, formatNum, formatSignedEuro } from "./format.js";

const DURATION = 1000;

const shown = new Map();
const jobs = new WeakMap();

const formatters = {
  euro: (value) => formatEuro(value),
  signed: (value) => formatSignedEuro(value),
  jb: (value) => formatJb(value),
  int: (value) => formatNum(value, 0),
  num: (value) => formatNum(value, 1),
  hours: (value) => formatHours(value),
  gap: (value) => `${formatNum(value, 0)} fehlen`,
};

export function easeOutExpo(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return 1 - 2 ** (-10 * t);
}

export function prefersReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function formatterFor(kind) {
  return formatters[kind] || formatters.num;
}

function emptyText(kind) {
  if (kind === "jb") return formatJb(null);
  if (kind === "hours") return formatHours(null);
  if (kind === "num" || kind === "int" || kind === "gap") return "–";
  return "–";
}

export function cancelCount(node) {
  const job = jobs.get(node);
  if (job) cancelAnimationFrame(job);
  jobs.delete(node);
}

export function animateNode(node, { fromZero = false } = {}) {
  if (!node) return;
  const kind = node.dataset.kind;
  const format = formatterFor(kind);
  const raw = node.dataset.target ?? "";
  const key = node.dataset.bind || "";
  if (raw === "") {
    cancelCount(node);
    node.textContent = emptyText(kind);
    if (key) shown.delete(key);
    return;
  }
  const target = Number(raw);
  if (!Number.isFinite(target)) {
    cancelCount(node);
    node.textContent = emptyText(kind);
    return;
  }
  const remembered = key && shown.has(key) ? shown.get(key) : null;
  const from = fromZero || node.dataset.from === "0" ? 0 : (Number.isFinite(remembered) ? remembered : 0);
  const paint = (value, final = false) => {
    node.textContent = format(final ? target : value);
    if (key) shown.set(key, final ? target : value);
  };
  cancelCount(node);
  if (prefersReducedMotion() || Math.abs(target - from) < 0.0005) {
    paint(target, true);
    node.style.minWidth = "";
    return;
  }
  const widest = Math.max(String(format(from)).length, String(format(target)).length);
  node.style.minWidth = `${widest}ch`;
  const started = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - started) / DURATION);
    if (t >= 1) {
      paint(target, true);
      jobs.delete(node);
      return;
    }
    paint(from + (target - from) * easeOutExpo(t));
    jobs.set(node, requestAnimationFrame(tick));
  };
  paint(from);
  jobs.set(node, requestAnimationFrame(tick));
}

export function playCounts(root, options) {
  if (!root) return;
  root.querySelectorAll("[data-bind][data-kind]").forEach((node) => animateNode(node, options));
}

export function drawStrokes(root) {
  if (!root) return;
  root.querySelectorAll("[data-stroke]").forEach((el) => {
    const from = Number(el.dataset.strokeFrom);
    const to = Number(el.dataset.strokeTo);
    if (el.dataset.strokeArray) el.style.strokeDasharray = el.dataset.strokeArray;
    const apply = (value) => {
      el.style.strokeDashoffset = String(value);
    };
    if (!Number.isFinite(from) || !Number.isFinite(to) || prefersReducedMotion()) {
      apply(Number.isFinite(to) ? to : 0);
      return;
    }
    const started = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - started) / 1100);
      apply(from + (to - from) * easeOutExpo(t));
      if (t < 1) requestAnimationFrame(tick);
    };
    apply(from);
    requestAnimationFrame(tick);
  });
}

const scales = new Map();

export function growMarks(root, { fromZero = false } = {}) {
  if (!root) return;
  root.querySelectorAll("[data-scale]").forEach((el) => {
    const target = Math.max(0, Number(el.dataset.scale) || 0);
    const axis = el.dataset.axis === "y" ? "Y" : "X";
    const key = el.dataset.scaleKey || "";
    const previous = !fromZero && key && scales.has(key) ? scales.get(key) : null;
    const origin = axis === "Y" ? "center bottom" : "left center";
    el.style.transformOrigin = origin;
    const reduced = prefersReducedMotion();
    const start = reduced ? target : previous == null ? 0 : previous;
    el.style.transition = "none";
    el.style.transform = `scale${axis}(${start})`;
    if (!reduced && Math.abs(target - start) >= 0.001) {
      requestAnimationFrame(() => {
        el.style.transition = "transform 1s cubic-bezier(0.16, 1, 0.3, 1)";
        el.style.transform = `scale${axis}(${target})`;
      });
    }
    if (key) scales.set(key, target);
  });
}

export function openLayer(el) {
  if (!el) return;
  el.hidden = false;
  el.classList.remove("is-closing");
  el.classList.remove("is-open");
  if (prefersReducedMotion()) return;
  void el.offsetWidth;
  el.classList.add("is-open");
}

export function closeLayer(el, done) {
  if (!el || el.hidden) {
    done?.();
    return;
  }
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    el.removeEventListener("animationend", onEnd);
    el.classList.remove("is-open", "is-closing");
    el.hidden = true;
    done?.();
  };
  const onEnd = (event) => {
    if (event.animationName !== "layer-out") return;
    finish();
  };
  if (prefersReducedMotion()) {
    finish();
    return;
  }
  el.classList.remove("is-open");
  el.classList.add("is-closing");
  el.addEventListener("animationend", onEnd);
  window.setTimeout(finish, 420);
}
