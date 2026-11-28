import test from "node:test";
import assert from "node:assert/strict";
import { predictFromVisualCandles } from "./next-candle-predictor.js";

const region = { left:0, top:0, right:1000, bottom:1000 };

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
  const result = predictFromVisualCandles({ candles: bullish, region, lookback: 5 });
  assert.equal(result.signal, "CALL");
  assert.equal(result.detectedCandles, 5);
  assert.equal(result.source, "APK_YELLOW_BOX_CANDLE_PIXELS");
  assert.equal(result.latestCandleState, "UNCONFIRMED");
});

test("10-bar bearish visual sequence predicts PUT", () => {
  const result = predictFromVisualCandles({ candles: bearish, region, lookback: 10 });
  assert.equal(result.signal, "PUT");
  assert.equal(result.detectedCandles, 10);
});

test("analyzes fewer candles immediately instead of waiting for a fixed count", () => {
  const result = predictFromVisualCandles({ candles: bullish.slice(0, 4), region, lookback: 5 });
  assert.equal(result.detectedCandles, 4);
  assert.notEqual(result.status, "CANDLE_HISTORY_INSUFFICIENT");
});

test("rejects malformed candle geometry rather than guessing", () => {
  const malformed = [...bullish.slice(0, 4), {
    x: 300, color: "GREEN", openY: 100, closeY: 120, highY: 130, lowY: 110
  }];
  const result = predictFromVisualCandles({ candles: malformed, region, lookback: 5 });
  assert.equal(result.signal, "CALL");
  assert.equal(result.detectedCandles, 4);
});

test("a dominant upper wick on the latest candle flags rejection and predicts PUT", () => {
  const candles = bullish.map((c, i) => i === 4
    ? { ...c, color: "GREEN", openY: 140, closeY: 120, highY: 80, lowY: 145 }
    : c);
  const result = predictFromVisualCandles({ candles, region, lookback: 5 });
  assert.equal(result.signal, "PUT");
  assert.equal(result.setup, "UPPER_WICK_PRICE_REJECTION");
});


test("analyzes every candle in the ROI even when lookback is smaller", () => {
  const candles = Array.from({ length: 15 }, (_, i) => ({
    x: 20 + i * 20, color: i % 2 ? "RED" : "GREEN",
    openY: 120, closeY: 130, highY: 110, lowY: 140
  }));
  const result = predictFromVisualCandles({ candles, region, lookback: 5 });
  assert.equal(result.inputCandles, 15);
  assert.equal(result.detectedCandles, 15);
  assert.equal(result.analyzedCandles, 15);
});

test("does not analyze candles outside the yellow ROI", () => {
  const result = predictFromVisualCandles({
    candles: bullish,
    region: { left:150, top:0, right:260, bottom:1000 },
    lookback: 100
  });
  assert.equal(result.detectedCandles, 3);
  assert.equal(result.analyzedCandles, 3);
});

test("filters 1-2px color flecks so nine real ROI candles remain nine", () => {
  const realCandles = Array.from({ length: 9 }, (_, i) => ({
    x: 80 + i * 40, xLeft: 68 + i * 40, xRight: 92 + i * 40, pixelWidth: 25,
    color: i % 2 ? "RED" : "GREEN",
    openY: 140, closeY: 170, highY: 125, lowY: 185
  }));
  const pixelNoise = Array.from({ length: 10 }, (_, i) => ({
    x: 20 + i * 5, xLeft: 20 + i * 5, xRight: 20 + i * 5,
    pixelWidth: i % 2 ? 1 : 2, color: "RED",
    openY: 140, closeY: 170, highY: 125, lowY: 185
  }));
  const result = predictFromVisualCandles({ candles: [...realCandles, ...pixelNoise], region });
  assert.equal(result.inputCandles, 19);
  assert.equal(result.detectedCandles, 9);
  assert.equal(result.analyzedCandles, 9);
});

test("waits when the APK has not supplied a valid yellow ROI", () => {
  const result = predictFromVisualCandles({ candles: bullish, lookback: 100 });
  assert.equal(result.signal, "WAIT");
  assert.equal(result.status, "ROI_BOUNDS_MISSING");
});
