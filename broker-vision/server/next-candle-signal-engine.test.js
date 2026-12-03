import test from "node:test";
import assert from "node:assert/strict";
import { NextCandleSignalEngine } from "./next-candle-signal-engine.js";

test("WATCH fires once during 6..10 seconds remaining without vibration",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  const s=e.onPriceTick(1.1,b+42_000);
  assert.equal(s.phase,"WATCH_WINDOW");
  assert.deepEqual(s.alert,{type:"WATCH",direction:null,target:"NEXT_CANDLE",sound:true,light:true,vibrate:false});
  assert.equal(e.onPriceTick(1.10001,b+43_000).alert,null);
});

test("real ticks aggregate aligned 2s OHLC and empty buckets are omitted",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1,b+100);
  e.onPriceTick(1.1002,b+900);
  e.onPriceTick(1.1001,b+2100);
  e.onPriceTick(1.1003,b+6100);
  const s=e.getState(b+6100);
  assert.equal(s.micro2sCount,3);
  assert.deepEqual(s.recentMicro2s.map(x=>x.bucketStartSec),[b/1000,b/1000+2,b/1000+6]);
  assert.deepEqual([s.recentMicro2s[0].open,s.recentMicro2s[0].high,s.recentMicro2s[0].low,s.recentMicro2s[0].close],
    [1.1,1.1002,1.1,1.1002]);
  assert.equal(s.recentMicro2s[0].tickCount,2);
});

test("CALL confirms sustained upward momentum early in the entry window and holds 30 seconds",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1000,b+43_100,null,4);
  e.onPriceTick(1.1001,b+44_100,null,4);
  e.onPriceTick(1.1002,b+45_100,null,4);
  e.onPriceTick(1.1003,b+46_100,null,4);
  const s=e.onPriceTick(1.1004,b+47_100,null,4);
  assert.equal(s.signal,"CALL");
  assert.equal(s.phase,"SIGNAL");
  assert.equal(s.holdRemainingSec,30);
  assert.equal(s.alert.type,"SIGNAL");
  assert.equal(s.alert.vibrate,true);
  assert.equal(e.getState(b+77_099).signal,"CALL");
  assert.equal(e.getState(b+77_100).signal,null);
});

test("PUT confirms sustained downward momentum symmetrically",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1004,b+43_100,null,4);
  e.onPriceTick(1.1003,b+44_100,null,4);
  e.onPriceTick(1.1002,b+45_100,null,4);
  e.onPriceTick(1.1001,b+46_100,null,4);
  const s=e.onPriceTick(1.1000,b+47_100,null,4);
  assert.equal(s.signal,"PUT");
});

test("small alternating one-tick fluctuations do not create a false CALL or PUT",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1000,b+43_100,null,4);
  e.onPriceTick(1.1001,b+44_100,null,4);
  e.onPriceTick(1.1000,b+45_100,null,4);
  e.onPriceTick(1.1001,b+46_100,null,4);
  const s=e.onPriceTick(1.1000,b+47_100,null,4);
  assert.equal(s.signal,null);
  assert.equal(s.phase,"SIGNAL_WINDOW");
});

test("EMA5 is the only decision indicator; micro-candle context does not veto it",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  // Add opposing-looking micro bars first; the five latest real prices alone decide.
  e.onPriceTick(1.1000,b+40_100,null,4);
  e.onPriceTick(1.1001,b+43_100,null,4);
  e.onPriceTick(1.1002,b+44_100,null,4);
  e.onPriceTick(1.1003,b+45_100,null,4);
  const s=e.onPriceTick(1.1004,b+47_100,null,4);
  assert.equal(s.signal,"CALL");
  assert.equal(s.indicator,"EMA5_ONLY");
  assert.equal(s.ema5.direction,"CALL");
  assert.equal(s.ema5.samples,5);
});

test("EMA5 remains STANDBY until five real APK price samples are available",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1,b+43_100,null,4);
  e.onPriceTick(1.1001,b+44_100,null,4);
  e.onPriceTick(1.1002,b+45_100,null,4);
  e.onPriceTick(1.1003,b+46_100,null,4);
  const s=e.getState(b+47_100);
  assert.equal(s.signal,null);
  assert.equal(s.ema5.direction,"STANDBY");
  assert.equal(s.ema5.samples,4);
});

test("sparse ticks do not create synthetic 2s candles and fallback remains operational",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1,b+100);
  const s=e.onPriceTick(1.1001,b+15_100);
  assert.equal(s.micro2sCount,2);
  assert.equal(s.recentMicro2s.length,2);
  assert.ok(s.recentMicro2s.every(x=>x.tickCount===1));
  assert.equal(s.signal,null);
});

test("invalid price does not mutate candle or tick history",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1,b+20_000);
  const s=e.onPriceTick(NaN,b+55_000);
  assert.equal(s.currentCandle.close,1.1);
  assert.equal(s.tickCount,1);
});

test("completed M1 candles and micro-candles retain a rolling 2-minute lookback",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  for(let minute=0;minute<4;minute++){
    e.onPriceTick(1.1+minute*0.0001,b+minute*60_000+100);
    e.onPriceTick(1.1001+minute*0.0001,b+minute*60_000+2_100);
  }
  const s=e.getState(b+180_100);
  assert.equal(s.historyCount,3);
  assert.ok(s.recentMicro2s.length<=5);
  assert.ok(s.micro2sCount>0);
});

test("raw APK ticks are retained across two previous M1 candles and the current M1 candle",()=>{
  const e=new NextCandleSignalEngine(),b=Date.UTC(2026,0,1,0,0,0);
  e.onPriceTick(1.1,b+100,null,5);
  e.onPriceTick(1.1001,b+60_100,null,5);
  e.onPriceTick(1.1002,b+120_100,null,5);
  const s=e.getState(b+120_100);
  assert.equal(s.rawTickCount,3);
  assert.deepEqual(e.rawTicks.map(t=>t.timestampMs),[b+100,b+60_100,b+120_100]);
});
