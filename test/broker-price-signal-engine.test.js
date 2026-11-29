const test = require('node:test');
const assert = require('node:assert/strict');
const { BrokerPriceSignalEngine } = require('../src/broker-price-signal-engine');

test('builds M1 candle from APK timestamps and enters watch window', () => {
  const engine = new BrokerPriceSignalEngine();
  const start = 1_800_000_000_000;
  engine.recordTick(1.1000, start + 1_000, start + 1_000);
  const state = engine.getState(start + 51_000);
  assert.equal(state.mode, 'WATCH_SCREEN');
  assert.equal(state.watchScreen, true);
  assert.equal(state.remainingSecInCandle, 9);
  assert.equal(state.candle.open, 1.1000);
});

test('emits CALL in the final five seconds and holds it for 30 seconds', () => {
  const engine = new BrokerPriceSignalEngine();
  const start = 1_800_000_000_000;
  engine.recordTick(1.1000, start + 1_000, start + 1_000);
  engine.recordTick(1.1002, start + 54_000, start + 54_000);
  const signal = engine.getState(start + 55_000);
  assert.equal(signal.mode, 'ORDER_SIGNAL');
  assert.equal(signal.signal, 'CALL');
  assert.equal(signal.signalRemainingSec, 30);
  assert.equal(engine.getState(start + 85_000).signal, 'STANDBY');
});

test('does not invent a direction when the final ticks are flat', () => {
  const engine = new BrokerPriceSignalEngine();
  const start = 1_800_000_000_000;
  engine.recordTick(1.1000, start + 1_000, start + 1_000);
  engine.recordTick(1.1000, start + 55_000, start + 55_000);
  const state = engine.getState(start + 56_000);
  assert.equal(state.signal, 'STANDBY');
  assert.equal(state.mode, 'WAITING_FOR_DIRECTION');
});

test('does not emit an order from stale APK ticks', () => {
  const engine = new BrokerPriceSignalEngine();
  const start = 1_800_000_000_000;
  engine.recordTick(1.1000, start + 48_000, start + 48_000);
  engine.recordTick(1.1002, start + 49_000, start + 49_000);
  const state = engine.getState(start + 55_500);
  assert.notEqual(state.signal, 'CALL');
});

test('waits through a neutral tick and signals when a later tick resolves direction', () => {
  const engine = new BrokerPriceSignalEngine();
  const start = 1_800_000_000_000;
  engine.recordTick(1.1000, start + 1_000, start + 1_000);
  engine.recordTick(1.1000, start + 55_000, start + 55_000);
  assert.equal(engine.getState(start + 56_000).signal, 'STANDBY');
  engine.recordTick(1.1001, start + 57_000, start + 57_000);
  assert.equal(engine.getState(start + 57_000).signal, 'CALL');
});
