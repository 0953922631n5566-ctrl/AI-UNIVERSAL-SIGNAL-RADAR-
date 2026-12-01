import test from "node:test";
import assert from "node:assert/strict";
import { NextCandleSignalEngine } from "./next-m1-candle-signal-engine.js";

test("WATCH fires once when 6-10 seconds remain and does not vibrate",()=>{
  const engine=new NextCandleSignalEngine();
  const start=Date.UTC(2026,11,1,12,0,0);
  const first=engine.onPriceTick(1.1,start+50_000); // 10 seconds left
  assert.equal(first.phase,"WATCH_WINDOW");
  assert.deepEqual(first.alert,{type:"WATCH",direction:null,sound:true,light:true,vibrate:false});
  const second=engine.onPriceTick(1.10001,start+51_000);
  assert.equal(second.alert,null);
});

test("CALL is issued in the final five seconds for the next candle and held 30 seconds",()=>{
  const engine=new NextCandleSignalEngine();
  const start=Date.UTC(2026,11,1,12,0,0);
  engine.onPriceTick(1.1,start+54_000); // 6 seconds left
  const signal=engine.onPriceTick(1.10002,start+55_000); // 5 seconds left
  assert.equal(signal.phase,"SIGNAL");
  assert.equal(signal.signal,"CALL");
  assert.equal(signal.alert.type,"SIGNAL");
  assert.equal(signal.alert.vibrate,true);
  assert.equal(signal.targetCandleStartSec,Math.floor(start/1000)+60);
  assert.equal(signal.holdRemainingSec,30);
  assert.equal(engine.getState(start+84_999).signal,"CALL");
  const reset=engine.getState(start+85_000);
  assert.equal(reset.signal,null);
  assert.equal(reset.holdRemainingSec,0);
});

test("PUT is issued from falling current-candle prices",()=>{
  const engine=new NextCandleSignalEngine();
  const start=Date.UTC(2026,11,1,12,1,0);
  engine.onPriceTick(1.2,start+55_000);
  const signal=engine.onPriceTick(1.19998,start+56_000);
  assert.equal(signal.signal,"PUT");
  assert.equal(signal.alert.direction,"PUT");
});

test("signal is emitted at most once per M1 candle",()=>{
  const engine=new NextCandleSignalEngine();
  const start=Date.UTC(2026,11,1,12,2,0);
  engine.onPriceTick(1.1,start+55_000);
  assert.equal(engine.onPriceTick(1.10002,start+56_000).signal,"CALL");
  assert.equal(engine.onPriceTick(1.10003,start+57_000).alert,null);
});
