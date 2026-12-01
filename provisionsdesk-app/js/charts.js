/** Dünne, monochrome Diagramme. Keine zweite Farbwelt. */

const INK = "#d7d7d8";
const DIM = "#3a3a3e";
const ACCENT = "#9eb0c2";

function num(value) {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(value ?? 0);
}

export function jbGauge(label, jb, milestones) {
  const top = milestones.at(-1)?.target ?? 12;
  const scale = top + 2.5;
  const value = jb == null ? 0 : Math.max(0, jb);
  const width = Math.min(240, (value / scale) * 240);
  const ticks = milestones.map((step) => ({
    label: step.label.replace("JB ", ""),
    at: (step.target / scale) * 240,
  }));
  return `
    <figure class="chart">
      <figcaption><span>${label}</span><strong>${jb == null ? "–" : num(jb)}</strong></figcaption>
      <svg viewBox="0 0 240 28" role="img" aria-label="${label}">
        <line x1="0" y1="14" x2="240" y2="14" stroke="${DIM}" stroke-width="1"></line>
        <line x1="0" y1="14" x2="${width}" y2="14" stroke="${ACCENT}" stroke-width="1"></line>
        ${ticks.map((tick) => `<line x1="${tick.at}" y1="8" x2="${tick.at}" y2="20" stroke="${INK}" stroke-width="1"></line>`).join("")}
      </svg>
      <div class="ticks">${ticks.map((tick) => `<span style="left:${(tick.at / 240) * 100}%">${tick.label}</span>`).join("")}</div>
    </figure>`;
}

export function provisionBars(parts) {
  const max = Math.max(1, ...parts.map((part) => part.value));
  return `
    <figure class="chart">
      <figcaption><span>Provision</span></figcaption>
      <div class="hbars">
        ${parts.map((part) => `
          <div class="hbar">
            <span>${part.label}</span>
            <span class="hbar-track"><span style="width:${(part.value / max) * 100}%"></span></span>
            <b>${part.text}</b>
          </div>`).join("")}
      </div>
    </figure>`;
}

export function provisionDonut(parts) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = 34;
  const circ = 2 * Math.PI * radius;
  let cursor = 0;
  const arcs = total
    ? parts.filter((part) => part.value > 0).map((part, index) => {
        const length = (part.value / total) * circ;
        const dash = `${length} ${circ - length}`;
        const stroke = index === 0 ? ACCENT : INK;
        const arc = `<circle cx="50" cy="50" r="${radius}" fill="none" stroke="${stroke}" stroke-width="1.25" stroke-dasharray="${dash}" stroke-dashoffset="${-cursor}" transform="rotate(-90 50 50)"></circle>`;
        cursor += length;
        return arc;
      })
    : [`<circle cx="50" cy="50" r="${radius}" fill="none" stroke="${DIM}" stroke-width="1.25"></circle>`];
  return `
    <figure class="chart chart--donut">
      <figcaption><span>Anteile</span></figcaption>
      <svg viewBox="0 0 100 100" role="img" aria-label="Anteile der Provision">${arcs.join("")}</svg>
    </figure>`;
}

export function quotaBars(parts) {
  return `
    <figure class="chart">
      <figcaption><span>Nettos / Stunde</span><span>Marke = Ziel</span></figcaption>
      <div class="hbars">
        ${parts.map((part) => {
          const pct = part.rate == null || !part.target ? 0 : Math.min(150, (part.rate / part.target) * 100);
          return `<div class="hbar">
            <span>${part.label}</span>
            <span class="hbar-track"><span class="quota-mark"></span><span style="width:${(pct / 150) * 100}%"></span></span>
            <b>${part.rate == null ? "–" : num(part.rate)}</b>
          </div>`;
        }).join("")}
      </div>
    </figure>`;
}

export function weekBars(weeks, target) {
  const max = Math.max(target, ...weeks.map((week) => week.paidHours), 1);
  return `
    <figure class="chart">
      <figcaption><span>Kalenderwoche</span><span>Ziel ${num(target)}</span></figcaption>
      <div class="vbars">
        ${weeks.map((week) => `
          <div class="vbar">
            <span class="vbar-col"><span style="height:${(week.paidHours / max) * 100}%"></span><i style="bottom:${(target / max) * 100}%"></i></span>
            <b>${week.week}</b>
          </div>`).join("")}
      </div>
    </figure>`;
}
