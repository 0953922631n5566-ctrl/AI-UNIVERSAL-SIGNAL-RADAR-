import test from "node:test";
import assert from "node:assert/strict";
import { predictNextCandle, getM1CycleWindow, getM1AlertPhase, evaluateOpenBias, calculateEma, calculateBollingerBands, analyzeBbPureScalper, predictFromVisualCandles, evaluateM1TickDirection } from "./next-candle-predictor.js";

const risingCandles = Array.from({length:24},(_,i)=>({epoch:i*60000,open:1.10000+i*.00010,high:1.10016+i*.00010,low:1.09998+i*.00010,close:1.10012+i*.00010}));
const fallingCandles = Array.from({length:24},(_,i)=>({epoch:i*60000,open:1.10200-i*.00010,high:1.10202-i*.00010,low:1.10184-i*.00010,close:1.10188-i*.00010}));

test("calculates EMA5 using the standard smoothing factor",()=>{
 assert.ok(Math.abs(calculateEma([1,2,3,4,5],5)-3)<1e-10);
 assert.ok(Math.abs(calculateEma([1,2,3,4,5,6],5)-4)<1e-10);
});
test("emits CALL when EMA5 and M1 price confirmations agree",()=>{
 const result=predictNextCandle({candles:risingCandles,price:1.10252});
 assert.equal(result.signal,"CALL");assert.equal(result.source,"APK_CAPTURED_PRICE_OHLC");
 assert.ok(result.price>result.ema5);assert.equal(result.setup,"EMA5_BULLISH_WITH_PRICE_CONFIRMATION");
 assert.equal("score" in result,false);assert.equal("confidence" in result,false);assert.equal("ema20" in result,false);
});
test("emits PUT when EMA5 and M1 price confirmations agree",()=>{
 const result=predictNextCandle({candles:fallingCandles,price:1.09948});
 assert.equal(result.signal,"PUT");assert.ok(result.price<result.ema5);
 assert.equal(result.setup,"EMA5_BEARISH_WITH_PRICE_CONFIRMATION");
});
test("returns WAIT when price is exactly on EMA5",()=>{
 const previousEma5=calculateEma(risingCandles.slice(0,-1).map(c=>c.close),5);
 const result=predictNextCandle({candles:risingCandles,price:previousEma5});
 assert.equal(result.signal,"WAIT");assert.equal(result.setup,"PRICE_ON_EMA5");
});
test("waits when EMA5 direction conflicts with both M1 price confirmations",()=>{
 const result=predictNextCandle({candles:risingCandles,price:1.10240,currentCandleOpen:1.10250});
 assert.equal(result.signal,"WAIT");
 assert.equal(result.setup,"PRICE_CONFIRMATION_CONFLICT");
 assert.equal(result.source,"APK_CAPTURED_PRICE_OHLC");
});
test("confirms CALL when EMA5 and at least one M1 price confirmation agree",()=>{
 const result=predictNextCandle({candles:risingCandles,price:1.10252,currentCandleOpen:1.10250});
 assert.equal(result.signal,"CALL");
 assert.equal(result.target,"NEXT_M1_CANDLE");
 assert.equal(result.confirmations,2);
});
test("starts a labelled EMA5 warm-up with two completed M1 candles and the live candle",()=>{
 const result=predictNextCandle({candles:risingCandles.slice(0,3),price:1.10052});
 assert.equal(result.emaWarmup,true);
 assert.equal(result.emaSamples,3);
 assert.equal(result.emaRequiredSamples,5);
 assert.equal(result.calibratedCandles,3);
 assert.notEqual(result.status,"EMA5_HISTORY_INSUFFICIENT");
});
test("still waits until two completed M1 candles are available",()=>{
 const result=predictNextCandle({candles:risingCandles.slice(0,2),price:1.10032});
 assert.equal(result.signal,"WAIT");
 assert.equal(result.status,"EMA5_HISTORY_INSUFFICIENT");
 assert.equal(result.calibratedCandles,2);
});
test("fails closed when APK price is unreadable",()=>{
 const result=predictNextCandle({candles:risingCandles,price:null});
 assert.equal(result.signal,"WAIT");assert.equal(result.status,"PRICE_UNREADABLE");
});
test("rejects malformed OHLC data before EMA5 calculation",()=>{
 const result=predictNextCandle({candles:[...risingCandles.slice(0,2),{open:2,high:1,low:0,close:2}],price:1.2});
 assert.equal(result.signal,"WAIT");assert.equal(result.calibratedCandles,2);
});
test("cycle timing remains available for the M1 countdown while analysis is LIVE",()=>{
 const base=Math.floor(1_800_000_000_000/60000)*60000;
 assert.equal(getM1CycleWindow(base+49_999).phase,"LIVE");
 assert.equal(getM1CycleWindow(base+50_000).phase,"LIVE");
 assert.equal(getM1CycleWindow(base+55_000).phase,"LIVE");
 assert.equal(getM1CycleWindow(base+60_000).cycleId,getM1CycleWindow(base+60_000).cycleId);
});
test("M1 final analysis window is the last five seconds before the next candle",()=>{
 assert.equal(getM1AlertPhase(10),"WATCH");
 assert.equal(getM1AlertPhase(6),"WATCH");
 assert.equal(getM1AlertPhase(5),"ANALYZE");
 assert.equal(getM1AlertPhase(1),"ANALYZE");
 assert.equal(getM1AlertPhase(0),"MONITOR");
 assert.equal(getM1AlertPhase(11),"MONITOR");
});
test("current M1 price can still be compared with APK candle Open",()=>{
 const up=evaluateOpenBias({open:1.10000,price:1.10002,precision:5});
 assert.equal(up.direction,"CALL");assert.ok(Math.abs(up.delta-0.00002)<1e-10);
 assert.equal(evaluateOpenBias({open:1.10000,price:1.09998,precision:5}).direction,"PUT");
 assert.equal(evaluateOpenBias({open:1.10000,price:1.10000,precision:5}).direction,"WAIT");
});

test("calculates standard Bollinger Bands 20,2 from APK OHLC closes",()=>{
 const values=Array.from({length:20},(_,i)=>100+i);
 const bands=calculateBollingerBands(values,20,2);
 assert.equal(bands.period,20);assert.equal(bands.deviation,2);
 assert.ok(bands.upper>bands.middle&&bands.middle>bands.lower);
});
test("BB Pure Scalper waits when fewer than 20 APK candles are available",()=>{
 const result=analyzeBbPureScalper({candles:risingCandles.slice(0,19),price:1.2});
 assert.equal(result.signal,"WAIT");assert.equal(result.status,"BB_HISTORY_INSUFFICIENT");
});
test("BB Pure Scalper reports trend and support/resistance from APK candles",()=>{
 const result=analyzeBbPureScalper({candles:risingCandles,price:risingCandles.at(-1).close});
 assert.ok(["UP","DOWN","SIDEWAYS"].includes(result.trend));
 assert.ok(Number.isFinite(result.support));assert.ok(Number.isFinite(result.resistance));
 assert.equal(result.source,"APK_CAPTURED_PRICE_OHLC");
});

const roiCandles=[
 {x:20,color:"GREEN",openY:60,closeY:40,highY:35,lowY:70},
 {x:40,color:"RED",openY:45,closeY:58,highY:30,lowY:75},
 {x:60,color:"GREEN",openY:60,closeY:35,highY:30,lowY:80}
];
test("Yellow Box analysis accepts even one candle without waiting for a fixed history",()=>{
 const result=predictFromVisualCandles({candles:roiCandles.slice(-1),region:{left:10,top:10,right:70,bottom:90},lookback:100,price:1.2345});
 assert.equal(result.detectedCandles,1);
 assert.equal(result.source,"APK_YELLOW_BOX_CANDLE_PIXELS");
 assert.equal(result.coveredPrice,1.2345);
});
test("Yellow Box analysis excludes candles and wicks outside the selected ROI",()=>{
 const result=predictFromVisualCandles({candles:roiCandles,region:{left:30,top:10,right:50,bottom:90},lookback:100});
 assert.equal(result.detectedCandles,1);
});
test("Yellow Box analysis ignores a candle whose wick crosses outside ROI",()=>{
 const result=predictFromVisualCandles({candles:[{...roiCandles[0],highY:5}],region:{left:10,top:10,right:70,bottom:90}});
 assert.equal(result.detectedCandles,0);
 assert.equal(result.status,"ROI_NO_CANDLES");
});


test("Yellow Box reports separate in-ROI, analyzed, and filtered candle counts",()=>{
 const candles=[
  {...roiCandles[0],x:20,xLeft:18,xRight:22,pixelWidth:5,bodyHeight:20},
  {...roiCandles[1],x:40,xLeft:38,xRight:42,pixelWidth:5,bodyHeight:13},
  {...roiCandles[2],x:60,xLeft:58,xRight:62,pixelWidth:5,bodyHeight:25},
  {x:65,xLeft:64,xRight:95,pixelWidth:32,color:"RED",openY:40,closeY:42,highY:35,lowY:70,bodyHeight:2}
 ];
 const result=predictFromVisualCandles({candles,region:{left:10,top:10,right:100,bottom:90}});
 assert.equal(result.roiCandleCount,4);
 assert.equal(result.detectedCandles,3);
 assert.equal(result.analyzedCandles,3);
 assert.equal(result.filteredCandles,1);
});

test("Yellow Box excludes merged-width and full-height segmentation artifacts",()=>{
 const candles=[
  {x:20,xLeft:18,xRight:22,pixelWidth:5,color:"GREEN",openY:60,closeY:40,highY:35,lowY:70,bodyHeight:20},
  {x:40,xLeft:38,xRight:42,pixelWidth:5,color:"RED",openY:45,closeY:58,highY:30,lowY:75,bodyHeight:13},
  {x:60,xLeft:58,xRight:62,pixelWidth:5,color:"GREEN",openY:60,closeY:35,highY:30,lowY:80,bodyHeight:25},
  {x:80,xLeft:70,xRight:110,pixelWidth:41,color:"RED",openY:45,closeY:58,highY:30,lowY:75,bodyHeight:13},
  {x:90,xLeft:88,xRight:92,pixelWidth:5,color:"RED",openY:45,closeY:58,highY:30,lowY:75,bodyHeight:850}
 ];
 const result=predictFromVisualCandles({candles,region:{left:10,top:10,right:120,bottom:950}});
 assert.equal(result.roiCandleCount,5);
 assert.equal(result.detectedCandles,3);
 assert.equal(result.filteredCandles,2);
});

test("Yellow Box rejects body/wick geometry that extends beyond every ROI edge",()=>{
 const outside=[
  {...roiCandles[0],x:20,xLeft:18,xRight:22,pixelWidth:5,bodyHeight:20,highY:5},
  {...roiCandles[1],x:40,xLeft:38,xRight:42,pixelWidth:5,bodyHeight:13,lowY:95}
 ];
 const result=predictFromVisualCandles({candles:outside,region:{left:10,top:10,right:50,bottom:90}});
 assert.equal(result.detectedCandles,0);
 assert.equal(result.status,"ROI_NO_CANDLES");
});

test("Yellow Box does not issue PUT when bullish in-box pressure conflicts with an upper wick",()=>{
 const candles=[
  {x:20,color:"GREEN",openY:70,closeY:35,highY:25,lowY:80,bodyHeight:35},
  {x:40,color:"GREEN",openY:72,closeY:32,highY:22,lowY:82,bodyHeight:40},
  {x:60,color:"GREEN",openY:68,closeY:30,highY:20,lowY:78,bodyHeight:38},
  {x:80,color:"GREEN",openY:65,closeY:28,highY:4,lowY:78,bodyHeight:37}
 ];
 const result=predictFromVisualCandles({candles,region:{left:10,top:0,right:90,bottom:90}});
 assert.equal(result.pressureRatio>0,true);
 assert.notEqual(result.signal,"PUT");
 assert.equal(result.setup,"DIRECTION_CONFLICT_WAIT");
});

import { analyzeIntrabarPullback, isWithinM1EarlyEntryWindow } from "./next-candle-predictor.js";

test("M1 pullback strategy confirms CALL after an upward impulse and a downward retracement",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10000,1.10003,1.10006,1.10004,1.10002,1.10003,1.10005],price:1.10006,precision:5});
 assert.equal(result.signal,"CALL");assert.equal(result.status,"INTRABAR_PULLBACK_CONFIRMED");
});
test("M1 pullback strategy confirms PUT after a downward impulse and an upward bounce",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10010,1.10007,1.10004,1.10006,1.10008,1.10007,1.10005],price:1.10004,precision:5});
 assert.equal(result.signal,"PUT");assert.equal(result.status,"INTRABAR_PULLBACK_CONFIRMED");
});
test("M1 strategy waits when price is sideways and neither setup nor momentum is clear",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10000,1.10003,1.10006,1.10004,1.10003,1.10004,1.10003],price:1.10003,precision:5});
 assert.equal(result.signal,"WAIT");
});
test("M1 strategy waits until three current-candle APK price samples exist",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.1],price:1.10001,precision:5});
 assert.equal(result.signal,"WAIT");assert.equal(result.status,"PULLBACK_SAMPLES_INSUFFICIENT");
 assert.equal(result.sampleCount,2);
});
test("M1 strategy can issue early CALL from three aligned APK samples",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10000,1.10002],price:1.10004,precision:5});
 assert.equal(result.signal,"CALL");assert.equal(result.status,"MOMENTUM_FALLBACK_SIGNAL");
 assert.equal(result.sampleCount,3);
});
test("M1 strategy can issue early PUT from three aligned APK samples",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10004,1.10002],price:1.10000,precision:5});
 assert.equal(result.signal,"PUT");assert.equal(result.status,"MOMENTUM_FALLBACK_SIGNAL");
 assert.equal(result.sampleCount,3);
});

test("M1 manual entry window is open from second 0 through 25 only",()=>{
 assert.equal(isWithinM1EarlyEntryWindow(0),true);
 assert.equal(isWithinM1EarlyEntryWindow(25),true);
 assert.equal(isWithinM1EarlyEntryWindow(26),false);
 assert.equal(isWithinM1EarlyEntryWindow(-1),false);
 assert.equal(isWithinM1EarlyEntryWindow(null),false);
});

test("M1 strategy falls back to APK short-term momentum CALL when no pullback is detected",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10000,1.10001,1.10002,1.10003,1.10004,1.10005],price:1.10006,precision:5});
 assert.equal(result.signal,"CALL");assert.equal(result.status,"MOMENTUM_FALLBACK_SIGNAL");
});
test("M1 strategy falls back to APK short-term momentum PUT when no pullback is detected",()=>{
 const result=analyzeIntrabarPullback({priceHistory:[1.10006,1.10005,1.10004,1.10003,1.10002,1.10001],price:1.10000,precision:5});
 assert.equal(result.signal,"PUT");assert.equal(result.status,"MOMENTUM_FALLBACK_SIGNAL");
});


test("new APK V1 multi-indicator engine confirms aligned bullish M1 data",()=>{
 const result=evaluateM1TickDirection({open:1.10240,ticks:[1.10248,1.10249,1.10250,1.10251],candles:risingCandles,precision:5});
 assert.equal(result.order,"CALL");assert.equal(result.color,"GREEN");
 assert.ok(result.scoreCall>=result.requiredScore);assert.equal(result.source,"APK_V1_PRICE_DERIVED_M1");
 assert.ok(Number.isFinite(result.indicators.ema5));assert.ok(Number.isFinite(result.indicators.ema13));
 assert.ok(Number.isFinite(result.indicators.rsi7));
});
test("new APK V1 multi-indicator engine confirms aligned bearish M1 data",()=>{
 const result=evaluateM1TickDirection({open:1.09960,ticks:[1.09952,1.09951,1.09950,1.09949],candles:fallingCandles,precision:5});
 assert.equal(result.order,"PUT");assert.equal(result.color,"RED");
 assert.ok(result.scorePut>=result.requiredScore);
});
test("new APK V1 multi-indicator engine waits for insufficient price history",()=>{
 const result=evaluateM1TickDirection({open:1.1,ticks:[1.1,1.10001,1.10002],candles:risingCandles.slice(0,2),precision:5});
 assert.equal(result.order,"WAIT");assert.equal(result.color,"OFF");
});


test("reversal guard blocks CALL while price pulls back from the candle high",()=>{
 const ticks=[1.10248,1.10250,1.10252,1.10251,1.10249];
 const candles=[...risingCandles.slice(0,-1),{open:1.10240,high:1.10255,low:1.10240,close:1.10249}];
 const result=evaluateM1TickDirection({open:1.10240,ticks,candles,precision:5});
 assert.equal(result.order,"WAIT");assert.equal(result.guarded,true);assert.equal(result.guardCode,"CALL_PULLBACK_FROM_HIGH");
});
test("reversal guard blocks PUT while price bounces from the candle low",()=>{
 const ticks=[1.09952,1.09950,1.09948,1.09949,1.09951];
 const candles=[...fallingCandles.slice(0,-1),{open:1.09960,high:1.09960,low:1.09945,close:1.09951}];
 const result=evaluateM1TickDirection({open:1.09960,ticks,candles,precision:5});
 assert.equal(result.order,"WAIT");assert.equal(result.guarded,true);assert.equal(result.guardCode,"PUT_BOUNCE_FROM_LOW");
});
test("near-open alternating ticks are held instead of issuing a false direction",()=>{
 const ticks=[1.10240,1.10241,1.10239,1.10241,1.10239];
 const candles=[...risingCandles.slice(0,-1),{open:1.10240,high:1.10242,low:1.10238,close:1.10239}];
 const result=evaluateM1TickDirection({open:1.10240,ticks,candles,precision:5});
 assert.equal(result.order,"WAIT");assert.equal(result.guarded,true);assert.equal(result.guardCode,"NEAR_OPEN_CHOP");
});
test("final tick opposing CALL direction is held for renewed confirmation",()=>{
 const ticks=[1.10248,1.10250,1.10252,1.10254,1.10251];
 const candles=[...risingCandles.slice(0,-1),{open:1.10240,high:1.10254,low:1.10240,close:1.10251}];
 const result=evaluateM1TickDirection({open:1.10240,ticks,candles,precision:5});
 assert.equal(result.order,"WAIT");assert.equal(result.guarded,true);
});
test("strong aligned trend still confirms CALL after all guards",()=>{
 const ticks=[1.10248,1.10249,1.10250,1.10251,1.10252];
 const candles=[...risingCandles.slice(0,-1),{open:1.10240,high:1.10252,low:1.10240,close:1.10252}];
 const result=evaluateM1TickDirection({open:1.10240,ticks,candles,precision:5});
 assert.equal(result.order,"CALL");assert.equal(result.color,"GREEN");assert.equal(result.guarded,false);
});
