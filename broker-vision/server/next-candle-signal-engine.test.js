import test from "node:test";
import assert from "node:assert/strict";
import { NextCandleSignalEngine } from "./next-candle-signal-engine.js";

test("Next Candle engine emits WATCH once in the 6..10 second window without vibration",()=>{
  const engine=new NextCandleSignalEngine();
  const base=Date.UTC(2026,0,1,0,0,0);
  const state=engine.onPriceTick(1.1,base+49_000); // 10 seconds remain
  assert.equal(state.phase,"WATCH_WINDOW");
  assert.deepEqual(state.alert,{type:"WATCH",direction:null,target:"NEXT_CANDLE",sound:true,light:true,vibrate:false});
  assert.equal(engine.onPriceTick(1.10001,base+50_000).alert,null);
});

test("Next Candle engine emits CALL in the 1..5 second window and holds it for 30 seconds",()=>{
  const engine=new NextCandleSignalEngine();
  const base=Date.UTC(2026,0,1,0,0,0);
  const analysis={status:"READY",bars:60,trend:"UP",momentum:"BULLISH",indicators:{ema5:1.101,ema20:1.100,rsi14:60,macd:0.0002,macdSignal:0.0001,bollinger:{middle:1.1005}}};
  engine.onPriceTick(1.1,base+54_000,analysis); // 5 seconds remain
  const state=engine.onPriceTick(1.1001,base+55_000,analysis); // 4 seconds remain
  assert.equal(state.phase,"SIGNAL");
  assert.equal(state.signal,"CALL");
  assert.equal(state.holdRemainingSec,30);
  assert.equal(state.alert.type,"SIGNAL");
  assert.equal(state.alert.vibrate,true);
  assert.equal(engine.getState(base+84_999).signal,"CALL");
  assert.equal(engine.onPriceTick(1.1001,base+85_000).signal,null);
});

test("Next Candle engine rejects invalid prices without mutating the candle",()=>{
  const engine=new NextCandleSignalEngine();
  const base=Date.UTC(2026,0,1,0,0,0);
  engine.onPriceTick(1.1,base+20_000);
  const state=engine.onPriceTick(NaN,base+55_000);
  assert.equal(state.currentCandle.close,1.1);
  assert.equal(engine.ticks.length,1);
});

\ntest("indicator engine refuses to signal during indicator warmup",()=>{
  const engine=new NextCandleSignalEngine();
  const base=Date.UTC(2026,0,1,0,0,0);
  const warmup={status:"WARMUP",bars:8,indicators:{}};
  engine.onPriceTick(1.1,base+54_000,warmup);
  const state=engine.onPriceTick(1.1001,base+55_000,warmup);
  assert.equal(state.signal,null);
  assert.equal(state.source,"APK_V1_INDICATOR_NEXT_CANDLE_ENGINE");
});

test("indicator engine emits CALL only with aligned EMA, MACD, RSI, Bollinger and momentum votes",()=>{
  const engine=new NextCandleSignalEngine();
  const base=Date.UTC(2026,0,1,0,0,0);
  const analysis={status:"READY",bars:60,trend:"UP",momentum:"BULLISH",indicators:{
    ema5:1.101,ema20:1.100,ema50:1.099,rsi14:60,macd:0.0002,macdSignal:0.0001,
    bollinger:{middle:1.1005}
  }};
  engine.onPriceTick(1.101,base+54_000,analysis);
  const state=engine.onPriceTick(1.1011,base+55_000,analysis);
  assert.equal(state.signal,"CALL");
});
