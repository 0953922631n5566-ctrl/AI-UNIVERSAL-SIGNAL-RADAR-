import test from "node:test";
import assert from "node:assert/strict";
import { getM1AlertPhase, getM1CycleWindow, createM1HeldSignal, getActiveM1HeldSignal } from "../next-candle-predictor.js";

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

test("an order signal remains active for 30 seconds and then expires", () => {
  const held = createM1HeldSignal("CALL", 123, 1_800_000_000_000, 30_000);
  assert.equal(getActiveM1HeldSignal(held, 1_800_000_000_000).remainingHoldSec, 30);
  assert.equal(getActiveM1HeldSignal(held, 1_800_000_015_500).remainingHoldSec, 15);
  assert.equal(getActiveM1HeldSignal(held, 1_800_000_030_000), null);
});

test("an order signal can remain visible after the M1 candle rolls over", () => {
  const held = createM1HeldSignal("PUT", 123, 1_800_000_059_000, 30_000);
  const nextCandleState = getActiveM1HeldSignal(held, 1_800_000_065_000);
  assert.equal(nextCandleState.signal, "PUT");
  assert.equal(nextCandleState.remainingHoldSec, 24);
});
