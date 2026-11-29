import test from "node:test";
import assert from "node:assert/strict";
import { getM1AlertPhase, getM1CycleWindow } from "../next-candle-predictor.js";

test("M1 alert phase is WATCH only in the final 6 through 10 seconds", () => {
  for (const sec of [10, 9, 8, 7, 6]) assert.equal(getM1AlertPhase(sec), "WATCH");
  for (const sec of [11, 5, 4, 1, 0]) assert.notEqual(getM1AlertPhase(sec), "WATCH");
});

test("M1 alert phase is ANALYZE only in the final 1 through 5 seconds", () => {
  for (const sec of [5, 4, 3, 2, 1]) assert.equal(getM1AlertPhase(sec), "ANALYZE");
  for (const sec of [10, 6, 0]) assert.notEqual(getM1AlertPhase(sec), "ANALYZE");
});

test("M1 cycle reports seconds remaining using APK capture timestamp", () => {
  const start = 1_800_000_000_000;
  const cycle = getM1CycleWindow(start + 54_000);
  assert.equal(cycle.secondsToNextCandle, 6);
  assert.equal(cycle.elapsedSeconds, 54);
});
