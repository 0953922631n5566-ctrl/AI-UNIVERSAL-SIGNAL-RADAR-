import test from "node:test";
import assert from "node:assert/strict";
import { predictFromVisualCandles } from "./next-candle-predictor.js";

const bullish = Array.from({ length: 5 }, (_, i) => ({
  x: 100 + i * 40, color: "GREEN",
  openY: 140 - i * 2, closeY: 110 - i * 2,
  highY: 100 - i * 2, lowY: 150 - i * 2
}));
const bearish = Array.from({ length: 10 }, (_, i) => ({
  x: 100 + i * 30, color: "RED",
  openY: 100 + i * 2, closeY: 130 + i * 2,
  highY: 90 + i * 2, lowY: 140 + i * 2
}));

test("5-bar bullish visual sequence predicts CALL from APK candle ROI", () => {
  const result = predictFromVisualCandles({ candles: bullish, lookback: 5 });
  assert.equal(result.signal, "CALL");
  assert.equal(result.detectedCandles, 5);
  assert.equal(result.detectedCandles, 5);
  assert.equal(result.source, "APK_YELLOW_BOX_CANDLE_PIXELS");
  assert.equal(result.latestCandleState, "UNCONFIRMED");
});

test("10-bar bearish visual sequence predicts PUT", () => {
  const result = predictFromVisualCandles({ candles: bearish, lookback: 10 });
  assert.equal(result.signal, "PUT");
  assert.equal(result.detectedCandles, 10);
  assert.equal(result.detectedCandles, 10);
});

test("analyzes fewer candles immediately instead of waiting for a fixed count", () => {
  const result = predictFromVisualCandles({ candles: bullish.slice(0, 4), lookback: 5 });
  assert.equal(result.signal, "WAIT");
  assert.notEqual(result.status, "CANDLE_HISTORY_INSUFFICIENT");
});

test("rejects malformed candle geometry rather than guessing", () => {
  const malformed = [...bullish.slice(0, 4), {
    x: 300, color: "GREEN", openY: 100, closeY: 120, highY: 130, lowY: 110
  }];
  const result = predictFromVisualCandles({ candles: malformed, lookback: 5 });
  assert.equal(result.signal, "WAIT");
  assert.equal(result.detectedCandles, 4);
});

test("a dominant upper wick on the latest candle flags rejection and predicts PUT", () => {
  const candles = bullish.map((c, i) => i === 4
    ? { ...c, color: "GREEN", openY: 140, closeY: 120, highY: 80, lowY: 145 }
    : c);
  const result = predictFromVisualCandles({ candles, lookback: 5 });
  assert.equal(result.signal, "PUT");
  assert.equal(result.setup, "UPPER_WICK_PRICE_REJECTION");
});
