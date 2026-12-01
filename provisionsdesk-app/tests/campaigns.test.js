import assert from "node:assert/strict";
import test from "node:test";
import { orderGroups, readCampaigns } from "../js/campaigns.js";

test("Hauptkampagnen stehen vorne, der Rest folgt der festen Reihenfolge", () => {
  assert.deepEqual(
    orderGroups(["lead", "bestand", "zahn_kalt", "sterbe_kalt"], ["bestand", "sterbe_kalt"]),
    ["bestand", "sterbe_kalt", "zahn_kalt", "lead"],
  );
});

test("nicht ausgewählte Kampagnen werden nicht berechnet und nicht gezeigt", () => {
  assert.deepEqual(orderGroups(["zahn_kalt", "lead"], ["bestand", "lead"]), ["lead", "zahn_kalt"]);
  assert.deepEqual(orderGroups(["sterbe_kalt", "bestand"], []), ["bestand", "sterbe_kalt"]);
});

test("Profil liest die Auswahl und behandelt bestehende Profile als eingerichtet", () => {
  const fresh = readCampaigns({ onboarded: false, selected_groups: "{zahn_kalt,bestand}", main_group: "bestand" });
  assert.equal(fresh.onboarded, false);
  assert.deepEqual(fresh.selected_groups, ["zahn_kalt", "bestand"]);
  assert.deepEqual(orderGroups(fresh.selected_groups, fresh.main_groups), ["bestand", "zahn_kalt"]);
  assert.equal(readCampaigns({ display_name: "Ada" }).onboarded, true);
  assert.deepEqual(readCampaigns({ selected_groups: ["lead"] }).selected_groups, ["lead"]);
});
