import test from "node:test";
import assert from "node:assert/strict";
import { NextCandleSignalEngine } from "./next-candle-signal-engine.js";

const rising = [
  {open:1.1000,high:1.1008,low:1.0998,close:1.1006},
  {open:1.1006,high:1.1014,low:1.1004,close:1.1012},
  {open:1.1012,high:1.1020,low:1.1010,close:1.1018}
];
const finalFiveSeconds = () => Date.UTC(2026,0,1,0,0,0)+54_000;

test("waits until three completed candles are available", () => {
  const engine = new NextCandleSignalEngine();
  const result = engine.evaluateForNextCandle({closedCandles:rising.slice(0,2)});
  assert.equal(result.signal, null);
  assert.match(result.reason, /3/);
});

test("issues CALL when three-candle structure and live ticks agree", () => {
  const engine = new NextCandleSignalEngine();
  const base = finalFiveSeconds();
  let state;
  [1.1020,1.1021,1.1022,1.1023,1.1024].forEach((price,i) => {
    state = engine.onPriceTick(price, base+i*100, {closedCandles:rising});
  });
  assert.equal(state.signal, "CALL");
  assert.equal(state.alert?.target, "NEXT_CANDLE");
});

test("issues PUT when three-candle structure and live ticks agree", () => {
  const engine = new NextCandleSignalEngine();
  const falling = [
    {open:1.1020,high:1.1022,low:1.1012,close:1.1014},
    {open:1.1014,high:1.1016,low:1.1006,close:1.1008},
    {open:1.1008,high:1.1010,low:1.1000,close:1.1002}
  ];
  const base = finalFiveSeconds();
  let state;
  [1.1002,1.1001,1.1000,1.0999,1.0998].forEach((price,i) => {
    state = engine.onPriceTick(price, base+i*100, {closedCandles:falling});
  });
  assert.equal(state.signal, "PUT");
});

test("does not force a signal when historical candles and live ticks disagree", () => {
  const engine = new NextCandleSignalEngine();
  const base = finalFiveSeconds();
  let state;
  [1.1002,1.1001,1.1000,1.0999,1.0998].forEach((price,i) => {
    state = engine.onPriceTick(price, base+i*100, {closedCandles:rising});
  });
  assert.equal(state.signal, null);
});

test("blocks CALL when the latest candle shows strong upper-wick rejection", () => {
  const engine = new NextCandleSignalEngine();
  const rejection = [
    rising[0], rising[1],
    {open:1.1012,high:1.1030,low:1.1010,close:1.1018}
  ];
  const base = finalFiveSeconds();
  let state;
  [1.1020,1.1021,1.1022,1.1023,1.1024].forEach((price,i) => {
    state = engine.onPriceTick(price, base+i*100, {closedCandles:rejection});
  });
  assert.equal(state.signal, null);
  assert.match(state.decision.reason, /ไส้เทียน/);
});

test("does not signal when the three closed candles are mixed", () => {
  const engine = new NextCandleSignalEngine();
  const mixed = [rising[0], rising[1], {open:1.1018,high:1.1020,low:1.1010,close:1.1012}];
  const base = finalFiveSeconds();
  let state;
  [1.1020,1.1021,1.1022,1.1023,1.1024].forEach((price,i) => {
    state = engine.onPriceTick(price, base+i*100, {closedCandles:mixed});
  });
  assert.equal(state.signal, null);
});
