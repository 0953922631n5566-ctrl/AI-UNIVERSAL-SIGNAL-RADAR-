import test from "node:test";
import assert from "node:assert/strict";
import { evaluateM1TickDirection, getM1AlertPhase } from "./next-candle-predictor.js";

const BASE = 1.10000;
const STEP = 0.00001;

function makeHistory(direction = 1, count = 30) {
  return Array.from({ length: count }, (_, i) => {
    const close = BASE + direction * i * STEP;
    const open = close - direction * 2 * STEP;
    return { open, high: Math.max(open, close) + STEP, low: Math.min(open, close) - STEP, close };
  });
}

function runScenario(name, direction, tickMoves, options = {}) {
  const open = options.open ?? (BASE + direction * 30 * STEP);
  const candles = makeHistory(direction).map(c => {
    const shift = open - (BASE + direction * 30 * STEP);
    return { open:c.open+shift, high:c.high+shift, low:c.low+shift, close:c.close+shift };
  });
  const ticks = [open, ...tickMoves.map(n => open + n * STEP)];
  const last = ticks.at(-1);
  const candle = {
    open,
    high: Math.max(open, ...ticks),
    low: Math.min(open, ...ticks),
    close: last
  };
  candles.push(candle);
  const result = evaluateM1TickDirection({
    open, ticks, candles, precision: 5
  });
  return { name, expected: options.expected, result };
}

const scenarios = [
  runScenario("steady upward continuation", 1, [1,2,3,4,5,6,7,8], { expected: "CALL" }),
  runScenario("steady downward continuation", -1, [-1,-2,-3,-4,-5,-6,-7,-8], { expected: "PUT" }),
  runScenario("uptrend with shallow pullback then recovery", 1, [1,2,3,4,3,2,3,4,5], { expected: "CALL" }),
  runScenario("downtrend with shallow bounce then renewed fall", -1, [-1,-2,-3,-4,-3,-2,-3,-4,-5], { expected: "PUT" }),
  runScenario("late upward impulse still pulling back", 1, [2,4,6,8,7,6,5], { expected: "WAIT" }),
  runScenario("late downward impulse still bouncing", -1, [-2,-4,-6,-8,-7,-6,-5], { expected: "WAIT" }),
  runScenario("near-open alternating chop", 1, [1,-1,1,-1,1,-1], { expected: "WAIT", open: BASE }),
  runScenario("clean upward breakout from open", 1, [1,2,3,4,5,6], { expected: "CALL", open: BASE }),
  runScenario("clean downward breakdown from open", -1, [-1,-2,-3,-4,-5,-6], { expected: "PUT", open: BASE })
];

test("synthetic M1 price simulation reports every scenario and checks expected decisions", (t) => {
  const summary = [];
  for (const scenario of scenarios) {
    const actual = scenario.result.order;
    summary.push({ scenario: scenario.name, expected: scenario.expected, actual,
      candidate: scenario.result.candidate, guard: scenario.result.guardCode,
      callScore: scenario.result.scoreCall, putScore: scenario.result.scorePut,
      available: scenario.result.availableIndicators, required: scenario.result.requiredScore });
    t.diagnostic(JSON.stringify(summary.at(-1)));
    assert.equal(actual, scenario.expected, `${scenario.name}: ${scenario.result.reason}`);
  }
});

test("M1 timing keeps 6-10 seconds in WATCH and 1-5 seconds in ANALYZE", () => {
  for (let seconds = 6; seconds <= 10; seconds++) assert.equal(getM1AlertPhase(seconds), "WATCH");
  for (let seconds = 1; seconds <= 5; seconds++) assert.equal(getM1AlertPhase(seconds), "ANALYZE");
});
