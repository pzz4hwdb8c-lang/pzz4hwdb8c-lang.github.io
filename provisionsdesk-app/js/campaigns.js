/** Auswahl und Reihenfolge der Kampagnen. Die Provisionsformeln bleiben unberührt. */

export const CAMPAIGN_ORDER = ["lead", "bestand", "zahn_kalt", "sterbe_kalt"];
const REMAINDER_ORDER = ["bestand", "zahn_kalt", "sterbe_kalt", "lead"];

function asList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string") return [];
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  const inner = trimmed.startsWith("{") && trimmed.endsWith("}") ? trimmed.slice(1, -1) : trimmed;
  if (!inner) return [];
  return inner.split(",").map((part) => part.trim().replace(/^"|"$/g, "")).filter(Boolean);
}

export function normalizeCampaignList(value, fallback = []) {
  const seen = new Set();
  const result = [];
  for (const item of asList(value)) {
    const id = String(item);
    if (!CAMPAIGN_ORDER.includes(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result.length ? result : [...fallback];
}

/** Hauptkampagnen in gewählter Reihenfolge, danach die übrigen ausgewählten. */
export function orderGroups(selected, mainGroups) {
  const active = normalizeCampaignList(selected, []);
  const activeSet = new Set(active);
  const mains = normalizeCampaignList(mainGroups, []).filter((id) => activeSet.has(id));
  const rest = REMAINDER_ORDER.filter((id) => activeSet.has(id) && !mains.includes(id));
  return [...mains, ...rest];
}

export function readCampaigns(raw) {
  const selected = normalizeCampaignList(raw?.selected_groups, CAMPAIGN_ORDER);
  const mains = normalizeCampaignList(raw?.main_groups ?? (raw?.main_group ? [raw.main_group] : []), []).filter((id) => selected.includes(id));
  const explicitOff = raw?.onboarded === false || raw?.onboarded === "false";
  return {
    selected_groups: selected,
    main_groups: mains,
    main_group: mains[0] ?? null,
    onboarded: !explicitOff,
  };
}
