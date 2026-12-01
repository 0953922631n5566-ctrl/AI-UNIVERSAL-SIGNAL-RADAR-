import test from "node:test";
import assert from "node:assert/strict";
import { RollingTenCandleEngine } from "./rolling-ten-candle-engine.js";

function risingBars(count=10) {
  return Array.from({length:count},(_,i)=>{
    const open=1.1000+i*0.0001;
    return {open,high:open+0.00008,low:open-0.00001,close:open+0.00007,closed:true};
  });
}

test("waits until ten valid closed M1 candles are available",()=>{
  const engine=new RollingTenCandleEngine();
  const result=engine.evaluate({closedCandles:risingBars(9),ticks:[1.101,1.1011,1.1012,1.1013,1.1014],price:1.1015});
  assert.equal(result.order,"WAIT");
  assert.equal(result.status,"WARMING_UP");
  assert.equal(result.historicalCandles,9);
});

test("issues an independent CALL candidate when ten-candle context and live ticks agree",()=>{
  const engine=new RollingTenCandleEngine();
  const bars=risingBars(10);
  const result=engine.evaluate({closedCandles:bars,ticks:[1.10130,1.10131,1.10132,1.10133,1.10134],price:1.1015,precision:5});
  assert.equal(result.order,"CALL");
  assert.equal(result.historicalCandles,10);
  assert.equal(result.target,"NEXT_M1_CANDLE");
  assert.equal(result.engine,"ROLLING_10_CLOSED_M1_PLUS_LIVE_APK_TICKS");
});

test("does not signal without live tick confirmation",()=>{
  const engine=new RollingTenCandleEngine();
  const result=engine.evaluate({closedCandles:risingBars(10),ticks:[1.1013,1.1013,1.1013,1.1013,1.1013],price:1.1015});
  assert.equal(result.order,"WAIT");
  assert.equal(result.status,"WAITING_FOR_TEN_CANDLE_CONSENSUS");
});
