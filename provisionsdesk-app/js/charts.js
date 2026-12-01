/** Kleine SVG-Diagramme für die Monatsübersicht. */

const TONE = {
  lead: "#e0c48a",
  bestand: "#7dcec2",
  zahn_kalt: "#9bb6ef",
  sterbe_kalt: "#e0b1b8",
};

function num(value) {
  const text = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1, minimumFractionDigits: 0 }).format(value ?? 0);
  return text;
}

export function jbGauge(label, jb, milestones) {
  const top = milestones.at(-1)?.target ?? 12;
  const scale = top + 2.5;
  const value = jb == null ? 0 : Math.max(0, jb);
  const pct = Math.min(100, (value / scale) * 100);
  const ticks = milestones.map((step) => ({
    label: step.label.replace("JB ", ""),
    at: (step.target / scale) * 100,
  }));
  return `
    <figure class="chart">
      <figcaption>${label}<strong>${jb == null ? "–" : num(jb)}</strong></figcaption>
      <svg viewBox="0 0 240 36" role="img" aria-label="${label}">
        <rect x="0" y="14" width="240" height="8" rx="4" fill="#243044"></rect>
        <rect x="0" y="14" width="${(pct / 100) * 240}" height="8" rx="4" fill="currentColor"></rect>
        ${ticks.map((tick) => `<line x1="${(tick.at / 100) * 240}" y1="10" x2="${(tick.at / 100) * 240}" y2="26" stroke="#9aabC4" stroke-width="1"></line>`).join("")}
      </svg>
      <div class="ticks">${ticks.map((tick) => `<span style="left:${tick.at}%">${tick.label}</span>`).join("")}</div>
    </figure>`;
}

export function provisionBars(parts) {
  const max = Math.max(1, ...parts.map((part) => part.value));
  return `
    <figure class="chart">
      <figcaption>Provision je Kampagne</figcaption>
      <div class="hbars">
        ${parts.map((part) => `
          <div class="hbar">
            <span>${part.label}</span>
            <span class="hbar-track"><span style="width:${(part.value / max) * 100}%;background:${TONE[part.id]}"></span></span>
            <b>${part.text}</b>
          </div>`).join("")}
      </div>
    </figure>`;
}

export function provisionDonut(parts) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = 36;
  const circ = 2 * Math.PI * radius;
  let cursor = 0;
  const arcs = total
    ? parts.filter((part) => part.value > 0).map((part) => {
        const length = (part.value / total) * circ;
        const dash = `${length} ${circ - length}`;
        const arc = `<circle cx="50" cy="50" r="${radius}" fill="none" stroke="${TONE[part.id]}" stroke-width="12" stroke-dasharray="${dash}" stroke-dashoffset="${-cursor}" transform="rotate(-90 50 50)"></circle>`;
        cursor += length;
        return arc;
      })
    : [`<circle cx="50" cy="50" r="${radius}" fill="none" stroke="#243044" stroke-width="12"></circle>`];
  return `
    <figure class="chart chart--donut">
      <figcaption>Anteile</figcaption>
      <svg viewBox="0 0 100 100" role="img" aria-label="Anteile der Provision">${arcs.join("")}</svg>
    </figure>`;
}

export function quotaBars(parts) {
  return `
    <figure class="chart">
      <figcaption>Nettos je Stunde gegen die Quote</figcaption>
      <div class="hbars">
        ${parts.map((part) => {
          const pct = part.rate == null || !part.target ? 0 : Math.min(150, (part.rate / part.target) * 100);
          return `<div class="hbar">
            <span>${part.label}</span>
            <span class="hbar-track"><span class="quota-mark"></span><span style="width:${(pct / 150) * 100}%;background:${TONE[part.id]}"></span></span>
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
      <figcaption>Stunden je Kalenderwoche <span>Ziel ${num(target)} h</span></figcaption>
      <div class="vbars">
        ${weeks.map((week) => `
          <div class="vbar">
            <span class="vbar-col"><span style="height:${(week.paidHours / max) * 100}%"></span><i style="bottom:${(target / max) * 100}%"></i></span>
            <b>KW ${week.week}</b>
          </div>`).join("")}
      </div>
    </figure>`;
}
