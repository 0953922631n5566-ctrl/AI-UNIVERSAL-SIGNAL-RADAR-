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

  onPriceTick(price, timestampMs = Date.now(), marketAnalysis = null) {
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
      const decision = this.evaluateForNextCandle(marketAnalysis);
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

  evaluateForNextCandle(analysis) {
    // Indicator-driven decision: no legacy candle-colour-only fallback.
    // Require enough completed M1 history for EMA20, RSI14, MACD and Bollinger.
    if (!analysis || analysis.bars < 26 || analysis.status !== "READY") return null;
    const i = analysis.indicators || {};
    if (![i.ema5,i.ema20,i.rsi14,i.macd,i.macdSignal,i.bollinger?.middle].every(Number.isFinite)) return null;
    const price = Number(this.currentCandle?.close);
    if (!Number.isFinite(price)) return null;
    const callVotes = [
      analysis.trend === "UP",
      i.ema5 > i.ema20 && price > i.ema20,
      i.macd > i.macdSignal && i.macd > 0,
      i.rsi14 >= 52 && i.rsi14 <= 72,
      price > i.bollinger.middle && analysis.momentum === "BULLISH"
    ];
    const putVotes = [
      analysis.trend === "DOWN",
      i.ema5 < i.ema20 && price < i.ema20,
      i.macd < i.macdSignal && i.macd < 0,
      i.rsi14 <= 48 && i.rsi14 >= 28,
      price < i.bollinger.middle && analysis.momentum === "BEARISH"
    ];
    const call = callVotes.filter(Boolean).length;
    const put = putVotes.filter(Boolean).length;
    // Demand 4/5 aligned confirmations and at least a 3-vote separation.
    if (call >= 4 && call - put >= 3) return "CALL";
    if (put >= 4 && put - call >= 3) return "PUT";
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
      currentCandle:this.currentCandle,historyCount:this.candles.length,alert:alertEvent,source:"APK_V1_INDICATOR_NEXT_CANDLE_ENGINE"};
  }
}
