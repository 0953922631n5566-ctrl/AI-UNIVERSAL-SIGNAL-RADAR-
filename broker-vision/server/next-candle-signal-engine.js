/**
 * Next Candle Signal Engine (Pure Analyzer Module)
 * WATCH: 6..10 seconds remaining. SIGNAL: 1..5 seconds remaining.
 * A signal is held for 30 seconds. Uses APK numeric price ticks only.
 */
export class NextCandleSignalEngine {
  constructor() {
    this.candles = [];
    this.currentCandle = null;
    this.ticks = [];
    this.activeSignal = null;
    this.lastWatchBucket = null;
  }

  onPriceTick(price, timestampMs = Date.now()) {
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) return this.getState(timestampMs);
    const nowSec = Math.floor(timestampMs / 1000);
    const candleStartSec = Math.floor(nowSec / 60) * 60;
    const secInCandle = nowSec % 60;
    const secLeft = 59 - secInCandle;

    if (!this.currentCandle || this.currentCandle.startSec !== candleStartSec) {
      if (this.currentCandle) {
        this.candles.push({ ...this.currentCandle });
        if (this.candles.length > 20) this.candles.shift();
      }
      this.currentCandle = { startSec:candleStartSec, open:numPrice, high:numPrice, low:numPrice, close:numPrice };
      this.ticks = [];
      this.lastWatchBucket = null;
    } else {
      this.currentCandle.high = Math.max(this.currentCandle.high, numPrice);
      this.currentCandle.low = Math.min(this.currentCandle.low, numPrice);
      this.currentCandle.close = numPrice;
    }

    this.ticks.push({ price:numPrice, ts:timestampMs });
    if (this.ticks.length > 30) this.ticks.shift();
    if (this.activeSignal && timestampMs >= this.activeSignal.expiresAt) this.activeSignal = null;

    const isWatchWindow = secLeft >= 6 && secLeft <= 10;
    const isSignalWindow = secLeft >= 1 && secLeft <= 5;
    let alertEvent = null;

    if (isSignalWindow && !this.activeSignal) {
      const decision = this.evaluateForNextCandle();
      if (decision === "CALL" || decision === "PUT") {
        this.activeSignal = { direction:decision, issuedAt:timestampMs,
          expiresAt:timestampMs+30000, targetCandleStartSec:candleStartSec+60 };
        alertEvent = { type:"SIGNAL", direction:decision, target:"NEXT_CANDLE",
          sound:true, light:true, vibrate:true };
      }
    } else if (isWatchWindow && !this.activeSignal) {
      const watchKey = `${candleStartSec}_WATCH`;
      if (this.lastWatchBucket !== watchKey) {
        this.lastWatchBucket = watchKey;
        alertEvent = { type:"WATCH", direction:null, target:"NEXT_CANDLE",
          sound:true, light:true, vibrate:false };
      }
    }
    return this.getState(timestampMs, alertEvent);
  }

  evaluateForNextCandle() {
    const cur = this.currentCandle;
    if (!cur || this.ticks.length < 2) return null;
    const recentTicks = this.ticks.slice(-3);
    const avg3Ticks = recentTicks.reduce((sum,t)=>sum+t.price,0)/recentTicks.length;
    const prevPrice = this.ticks[this.ticks.length-2].price;
    const diffFromOpen = cur.close-cur.open;
    const swingRange = Math.max(cur.high-cur.low,0.00001);
    const prev1 = this.candles.length>=1?this.candles[this.candles.length-1]:null;
    const prev2 = this.candles.length>=2?this.candles[this.candles.length-2]:null;
    const prev1Dir = prev1?Math.sign(prev1.close-prev1.open):0;
    const prev2Dir = prev2?Math.sign(prev2.close-prev2.open):0;
    const isTwoPrevSameStrong = prev1Dir!==0&&prev1Dir===prev2Dir;

    const rawCall = cur.close>cur.open&&avg3Ticks>=cur.open;
    const pullBackTooDeepForCall = cur.close<prevPrice &&
      (cur.high-cur.close)>0.65*Math.max(cur.high-cur.open,0.00001);
    const weakFollowAfterRunUp = isTwoPrevSameStrong&&prev1Dir>0&&
      Math.abs(diffFromOpen)/swingRange<0.25;
    if(rawCall&&!pullBackTooDeepForCall&&!weakFollowAfterRunUp)return "CALL";

    const rawPut = cur.close<cur.open&&avg3Ticks<=cur.open;
    const bounceTooDeepForPut = cur.close>prevPrice &&
      (cur.close-cur.low)>0.65*Math.max(cur.open-cur.low,0.00001);
    const weakFollowAfterRunDown = isTwoPrevSameStrong&&prev1Dir<0&&
      Math.abs(diffFromOpen)/swingRange<0.25;
    if(rawPut&&!bounceTooDeepForPut&&!weakFollowAfterRunDown)return "PUT";
    return null;
  }

  getState(nowMs = Date.now(), alertEvent = null) {
    const nowSec = Math.floor(nowMs/1000);
    const secInCandle = nowSec%60;
    const secLeft = 59-secInCandle;
    let phase="IDLE",phaseLabel="รอจังหวะท้ายแท่ง";
    if(this.activeSignal&&nowMs<this.activeSignal.expiresAt){
      phase="SIGNAL";phaseLabel=`สัญญาณ ${this.activeSignal.direction} (ค้าง 30s สำหรับแท่งถัดไป)`;
    } else if(secLeft>=1&&secLeft<=5){
      phase="SIGNAL_WINDOW";phaseLabel="5 วิสุดท้าย: ออกสัญญาณเข้าแท่งถัดไป";
    } else if(secLeft>=6&&secLeft<=10){
      phase="WATCH_WINDOW";phaseLabel="10 วิสุดท้าย: เฝ้าระวัง";
    }
    const holdRemainingSec=this.activeSignal&&nowMs<this.activeSignal.expiresAt
      ?Math.ceil((this.activeSignal.expiresAt-nowMs)/1000):0;
    return {phase,phaseLabel,secInCandle,secLeft,
      signal:this.activeSignal?this.activeSignal.direction:null,holdRemainingSec,
      currentCandle:this.currentCandle,historyCount:this.candles.length,alert:alertEvent};
  }
}
