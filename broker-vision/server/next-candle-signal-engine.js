/** Next Candle Signal Engine: real APK ticks + real 2-second micro-candles. */
export class NextCandleSignalEngine {
  constructor() {
    this.candles = [];
    this.currentCandle = null;
    this.ticks = [];
    this.microCandles = [];
    this.currentMicroCandle = null;
    this.activeSignal = null;
    this.lastWatchBucket = null;
  }

  onPriceTick(price, timestampMs = Date.now(), marketAnalysis = null) {
    const numPrice = Number(price), ts = Number(timestampMs);
    if (!Number.isFinite(numPrice) || numPrice <= 0 || !Number.isFinite(ts) || ts <= 0)
      return this.getState(Number.isFinite(ts) ? ts : Date.now());

    const nowSec = Math.floor(ts / 1000);
    const candleStartSec = Math.floor(nowSec / 60) * 60;
    const secInCandle = nowSec % 60, secLeft = 59 - secInCandle;

    if (!this.currentCandle || candleStartSec > this.currentCandle.startSec) {
      if (this.currentCandle) {
        this.candles.push({ ...this.currentCandle, closed: true });
        if (this.candles.length > 20) this.candles.shift();
      }
      this.currentCandle = { startSec:candleStartSec, open:numPrice, high:numPrice,
        low:numPrice, close:numPrice, ticks:1 };
      this.ticks = [];
      this.lastWatchBucket = null;
    } else if (candleStartSec === this.currentCandle.startSec) {
      this.currentCandle.high = Math.max(this.currentCandle.high, numPrice);
      this.currentCandle.low = Math.min(this.currentCandle.low, numPrice);
      this.currentCandle.close = numPrice;
      this.currentCandle.ticks += 1;
    } else {
      // Ignore stale M1 ticks rather than corrupting the active candle.
      return this.getState(ts);
    }

    this.ticks.push({ price:numPrice, ts });
    if (this.ticks.length > 300) this.ticks.shift();

    // Align each real tick to its 2-second wall-clock bucket.
    const bucketStartSec = Math.floor(Math.floor(ts / 1000) / 2) * 2;
    if (!this.currentMicroCandle || bucketStartSec > this.currentMicroCandle.bucketStartSec) {
      if (this.currentMicroCandle)
        this.microCandles.push({ ...this.currentMicroCandle, closed:true });
      this.currentMicroCandle = { bucketStartSec, startTimeMs:bucketStartSec * 1000,
        open:numPrice, high:numPrice, low:numPrice, close:numPrice, tickCount:1, closed:false };
    } else if (bucketStartSec === this.currentMicroCandle.bucketStartSec) {
      this.currentMicroCandle.high = Math.max(this.currentMicroCandle.high, numPrice);
      this.currentMicroCandle.low = Math.min(this.currentMicroCandle.low, numPrice);
      this.currentMicroCandle.close = numPrice;
      this.currentMicroCandle.tickCount += 1;
    }
    // Empty buckets are deliberately omitted; out-of-order ticks cannot rewrite history.

    const oldest = candleStartSec - 120;
    this.microCandles = this.microCandles.filter(c => c.bucketStartSec >= oldest);
    if (this.currentMicroCandle && this.currentMicroCandle.bucketStartSec < oldest)
      this.currentMicroCandle = null;

    if (this.activeSignal && ts >= this.activeSignal.expiresAt) this.activeSignal = null;
    const isWatchWindow = secLeft >= 6 && secLeft <= 10;
    const isSignalWindow = secLeft >= 1 && secLeft <= 5;
    let alertEvent = null;

    if (isSignalWindow && !this.activeSignal) {
      const decision = this.evaluateForNextCandle(marketAnalysis);
      if (decision === "CALL" || decision === "PUT") {
        this.activeSignal = { direction:decision, issuedAt:ts, expiresAt:ts+30000,
          targetCandleStartSec:candleStartSec+60 };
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
    return this.getState(ts, alertEvent);
  }

  getMicroCandlesForWindow() {
    const bars = [...this.microCandles];
    if (this.currentMicroCandle) bars.push({ ...this.currentMicroCandle, closed:false });
    const start = this.currentCandle?.startSec ?? Math.floor(Date.now()/60000)*60;
    return bars.filter(c => c.bucketStartSec >= start-120 && c.bucketStartSec < start+60)
      .sort((a,b) => a.bucketStartSec-b.bucketStartSec);
  }

  evaluateMicroReversal(direction) {
    const bars = this.getMicroCandlesForWindow(), recent = bars.slice(-3);
    if (recent.length < 2) return { blocked:false, count:bars.length };
    const latest = recent.at(-1), prior = recent.slice(0,-1);
    const price = Number(this.currentCandle?.close);
    const digits = Math.max(1,Math.min(10,(String(price).split(".")[1]||"").length||5));
    const tick = 10**(-digits);
    const bearish = recent.filter(c=>c.close<c.open).length;
    const bullish = recent.filter(c=>c.close>c.open).length;
    const priorLow = prior.length ? Math.min(...prior.map(c=>c.low)) : null;
    const priorHigh = prior.length ? Math.max(...prior.map(c=>c.high)) : null;
    if (direction === "CALL") {
      const sellRun = bearish===recent.length && recent[0].open-latest.close>=tick*2;
      const swingBreak = priorLow!==null && latest.close<priorLow-tick;
      if (sellRun||swingBreak) return { blocked:true, count:bars.length,
        reason:sellRun?"แท่งย่อย 2 วินาทีมีแรงขายต่อเนื่อง":"แท่งย่อยหลุด Swing Low ย่อย" };
    }
    if (direction === "PUT") {
      const buyRun = bullish===recent.length && latest.close-recent[0].open>=tick*2;
      const swingBreak = priorHigh!==null && latest.close>priorHigh+tick;
      if (buyRun||swingBreak) return { blocked:true, count:bars.length,
        reason:buyRun?"แท่งย่อย 2 วินาทีมีแรงซื้อดีดต่อเนื่อง":"แท่งย่อยทะลุ Swing High ย่อย" };
    }
    return { blocked:false, count:bars.length };
  }

  evaluateForNextCandle(analysis) {
    // Existing M1 indicator scoring remains unchanged; micro-candles only add a reversal guard.
    if (!analysis || analysis.bars < 26 || analysis.status !== "READY") return null;
    const i = analysis.indicators || {};
    if (![i.ema5,i.ema20,i.rsi14,i.macd,i.macdSignal,i.bollinger?.middle].every(Number.isFinite)) return null;
    const price = Number(this.currentCandle?.close);
    if (!Number.isFinite(price)) return null;
    const callVotes = [analysis.trend==="UP",i.ema5>i.ema20&&price>i.ema20,
      i.macd>i.macdSignal&&i.macd>0,i.rsi14>=52&&i.rsi14<=72,
      price>i.bollinger.middle&&analysis.momentum==="BULLISH"];
    const putVotes = [analysis.trend==="DOWN",i.ema5<i.ema20&&price<i.ema20,
      i.macd<i.macdSignal&&i.macd<0,i.rsi14<=48&&i.rsi14>=28,
      price<i.bollinger.middle&&analysis.momentum==="BEARISH"];
    const call=callVotes.filter(Boolean).length, put=putVotes.filter(Boolean).length;
    const candidate = call>=4&&call-put>=3 ? "CALL" : put>=4&&put-call>=3 ? "PUT" : null;
    if (!candidate) return null;
    return this.evaluateMicroReversal(candidate).blocked ? null : candidate;
  }

  getState(nowMs = Date.now(), alertEvent = null) {
    const nowSec=Math.floor(nowMs/1000), secInCandle=nowSec%60, secLeft=59-secInCandle;
    let phase="IDLE", phaseLabel="รอจังหวะท้ายแท่ง";
    if (this.activeSignal&&nowMs<this.activeSignal.expiresAt) {
      phase="SIGNAL"; phaseLabel=`สัญญาณ ${this.activeSignal.direction} (ค้าง 30s สำหรับแท่งถัดไป)`;
    } else if (secLeft>=1&&secLeft<=5) {
      phase="SIGNAL_WINDOW"; phaseLabel="5 วิสุดท้าย: ออกสัญญาณเข้าแท่งถัดไป";
    } else if (secLeft>=6&&secLeft<=10) {
      phase="WATCH_WINDOW"; phaseLabel="10 วิสุดท้าย: เฝ้าระวัง";
    }
    const holdRemainingSec=this.activeSignal&&nowMs<this.activeSignal.expiresAt
      ?Math.ceil((this.activeSignal.expiresAt-nowMs)/1000):0;
    const recentMicro2s=this.getMicroCandlesForWindow().slice(-5).map(c=>({
      bucketStartSec:c.bucketStartSec,open:c.open,high:c.high,low:c.low,close:c.close,
      tickCount:c.tickCount,closed:c.closed
    }));
    return { phase,phaseLabel,secInCandle,secLeft,
      signal:this.activeSignal?this.activeSignal.direction:null,holdRemainingSec,
      currentCandle:this.currentCandle,historyCount:this.candles.length,alert:alertEvent,
      micro2sCount:this.getMicroCandlesForWindow().length,recentMicro2s,
      source:"APK_V1_INDICATOR_NEXT_CANDLE_ENGINE" };
  }
}
