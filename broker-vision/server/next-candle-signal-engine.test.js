import test from "node:test";
import assert from "node:assert/strict";
import { NextCandleSignalEngine, analyzeMicroCandles } from "./next-candle-signal-engine.js";

function makeTrendBars(direction = "UP", count = 40) {
  const bars = [];
  let price = 1.1;
  const bullishTail = [0.00001, -0.00001, 0.00001, -0.00001, 0.00001, 0.00001, 0.00001];
  for (let i = 0; i < count; i++) {
    const baseStep = i % 3 === 2 ? -0.000005 : 0.00001;
    const step = i >= count - bullishTail.length
      ? bullishTail[i - (count - bullishTail.length)]
      : baseStep;
    const signedStep = direction === "UP" ? step : -step;
    const next = price + signedStep;
    bars.push({ bucketStartSec: i * 2, open: price,
      high: Math.max(price, next) + 0.000005,
      low: Math.min(price, next) - 0.000005,
      close: next, tickCount: 2, closed: true });
    price = next;
  }
  return bars;
}

test("WATCH fires once during 6..10 seconds remaining without vibration", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  const state = engine.onPriceTick(1.1, base + 49_000);
  assert.equal(state.phase, "WATCH_WINDOW");
  assert.deepEqual(state.alert, { type: "WATCH", direction: null, target: "NEXT_CANDLE",
    sound: true, light: true, vibrate: false });
  assert.equal(engine.onPriceTick(1.10001, base + 50_000).alert, null);
});

test("real APK ticks aggregate aligned 2s OHLC and empty buckets are omitted", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  engine.onPriceTick(1.1, base + 100);
  engine.onPriceTick(1.1002, base + 900);
  engine.onPriceTick(1.1001, base + 2_100);
  engine.onPriceTick(1.1003, base + 6_100);
  const state = engine.getState(base + 6_100);
  assert.equal(state.micro2sCount, 3);
  assert.deepEqual(state.recentMicro2s.map(bar => bar.bucketStartSec),
    [base / 1000, base / 1000 + 2, base / 1000 + 6]);
  assert.deepEqual([state.recentMicro2s[0].open, state.recentMicro2s[0].high,
    state.recentMicro2s[0].low, state.recentMicro2s[0].close], [1.1, 1.1002, 1.1, 1.1002]);
  assert.equal(state.recentMicro2s[0].tickCount, 2);
});

test("indicator analysis stays in WARMUP until at least 26 real 2s bars exist", () => {
  const warmup = analyzeMicroCandles(makeTrendBars("UP", 25));
  assert.equal(warmup.status, "WARMUP");
  assert.equal(warmup.timeframe, "2s");
  assert.equal(warmup.requiredBars, 26);
  const ready = analyzeMicroCandles(makeTrendBars("UP", 26));
  assert.equal(ready.status, "READY");
  assert.equal(ready.source, "APK_REAL_TICK_MICRO2S");
});

test("EMA 5/9/21, RSI 7, MACD 5/13/4 and Bollinger 14/2 are calculated from 2s bars", () => {
  const result = analyzeMicroCandles(makeTrendBars("UP", 40));
  assert.equal(result.status, "READY");
  for (const key of ["ema5", "ema9", "ema21", "rsi7", "macd", "macdSignal", "macdHistogram"]) {
    assert.ok(Number.isFinite(result.indicators[key]), `${key} should be finite`);
  }
  for (const key of ["middle", "upper", "lower"]) {
    assert.ok(Number.isFinite(result.indicators.bollinger[key]), `Bollinger ${key} should be finite`);
  }
  assert.equal(result.timeframe, "2s");
});

test("aligned bullish 2s indicators produce CALL and bearish 2s indicators produce PUT", () => {
  const bullish = analyzeMicroCandles(makeTrendBars("UP", 40));
  const bearish = analyzeMicroCandles(makeTrendBars("DOWN", 40));
  assert.equal(bullish.direction, "CALL");
  assert.ok(bullish.votes.callScore >= 4);
  assert.equal(bearish.direction, "PUT");
  assert.ok(bearish.votes.putScore >= 4);
});

test("engine emits next-M1 CALL only after 2s indicator confirmation and holds 30 seconds", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  const bars = makeTrendBars("UP", 40);
  for (const bar of bars) {
    const bucketMs = base + bar.bucketStartSec * 1000;
    engine.onPriceTick(bar.open, bucketMs + 100, null, 5);
    engine.onPriceTick(bar.close, bucketMs + 1_500, null, 5);
  }
  const state = engine.onPriceTick(bars.at(-1).close + 0.00001, base + 115_000, null, 5);
  assert.equal(state.phase, "SIGNAL");
  assert.equal(state.signal, "CALL");
  assert.equal(state.holdRemainingSec, 30);
  assert.equal(state.alert.type, "SIGNAL");
  assert.equal(state.alert.target, "NEXT_CANDLE");
  assert.equal(state.alert.vibrate, true);
  assert.equal(state.microAnalysis.timeframe, "2s");
  assert.equal(state.microAnalysis.direction, "CALL");
  assert.equal(engine.getState(base + 144_999).signal, "CALL");
  assert.equal(engine.getState(base + 145_000).signal, null);
});

test("indicator warmup never falls back to the legacy M1 analysis argument", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  const misleadingM1Analysis = { status: "READY", bars: 200, trend: "UP",
    momentum: "BULLISH", indicators: { ema5: 2, ema20: 1, rsi14: 60,
      macd: 1, macdSignal: 0, bollinger: { middle: 1 } } };
  engine.onPriceTick(1.1, base + 54_000, misleadingM1Analysis, 5);
  const state = engine.onPriceTick(1.1001, base + 55_000, misleadingM1Analysis, 5);
  assert.equal(state.signal, null);
  assert.equal(state.microAnalysis.status, "WARMUP");
  assert.equal(state.microAnalysis.source, "APK_REAL_TICK_MICRO2S");
});

test("invalid prices do not mutate candle or tick history", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  engine.onPriceTick(1.1, base + 20_000);
  const state = engine.onPriceTick(NaN, base + 55_000);
  assert.equal(state.currentCandle.close, 1.1);
  assert.equal(state.tickCount, 1);
});


test("raw APK ticks are retained across two previous M1 candles and the current M1 candle", () => {
  const engine = new NextCandleSignalEngine();
  const base = Date.UTC(2026, 0, 1, 0, 0, 0);
  engine.onPriceTick(1.1, base + 100, null, 5);
  engine.onPriceTick(1.1001, base + 60_100, null, 5);
  engine.onPriceTick(1.1002, base + 120_100, null, 5);
  const state = engine.getState(base + 120_100);
  assert.equal(state.rawTickCount, 3);
  assert.deepEqual(engine.rawTicks.map(tick => tick.timestampMs),
    [base + 100, base + 60_100, base + 120_100]);
});
