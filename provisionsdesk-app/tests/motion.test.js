import assert from "node:assert/strict";
import test from "node:test";
import { easeOutExpo } from "../js/motion.js";

test("easeOutExpo startet bei 0, endet bei 1 und eilt voraus", () => {
  assert.equal(easeOutExpo(0), 0);
  assert.equal(easeOutExpo(1), 1);
  assert.ok(easeOutExpo(0.5) > 0.9);
  assert.ok(easeOutExpo(0.2) > 0.2);
  assert.ok(easeOutExpo(-1) === 0);
  assert.ok(easeOutExpo(2) === 1);
  let previous = -1;
  for (let step = 0; step <= 10; step += 1) {
    const value = easeOutExpo(step / 10);
    assert.ok(value >= previous);
    previous = value;
  }
});
