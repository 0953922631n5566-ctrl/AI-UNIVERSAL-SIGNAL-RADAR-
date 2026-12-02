/**
 * Three-Candle Next M1 Signal Engine.
 * Uses three fully closed M1 candles plus current APK live-tick direction.
 * WATCH: 6..10 seconds remaining. SIGNAL: 1..5 seconds remaining.
 */
export class NextCandleSignalEngine {
  constructor() {
    this.currentCandle = null;
    this.ticks = [];
    this.activeSignal = null;
    this.lastWatchBucket = null;
    this.lastDecision = null;
  }

  onPriceTick(price, timestampMs = Date.now(), marketAnalysis = null) {
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice <= 0) return this.getState(timestampMs);
    const nowSec = Math.floor(timestampMs / 1000);
    const candleStartSec = Math.floor(nowSec / 60) * 60;
    const secInCandle = nowSec % 60;
    const secLeft = 59 - secInCandle;

    if (!this.currentCandle || this.currentCandle.startSec !== candleStartSec) {
      this.currentCandle = { startSec:candleStartSec, open:numPrice, high:numPrice, low:numPrice, close:numPrice };
      this.ticks = [];
      this.lastWatchBucket = null;
      this.lastDecision = null;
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
      this.lastDecision = decision;
      if (decision.signal === "CALL" || decision.signal === "PUT") {
        this.activeSignal = { direction:decision.signal, issuedAt:timestampMs,
          expiresAt:timestampMs+30000, targetCandleStartSec:candleStartSec+60,
          reason:decision.reason, score:decision.score };
        alertEvent = { type:"SIGNAL", direction:decision.signal, target:"NEXT_CANDLE",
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
    const history = Array.isArray(analysis?.closedCandles) ? analysis.closedCandles.slice(-3) : [];
    if (history.length < 3) return { signal:null, score:0, reason:`รอแท่ง M1 ปิดครบ 3 แท่ง (${history.length}/3)` };
    if (this.ticks.length < 5) return { signal:null, score:0, reason:"รอ Tick สดอย่างน้อย 5 จุดเพื่อยืนยันแรงราคา" };

    const candles = history.map(c => ({
      open:Number(c.open), high:Number(c.high), low:Number(c.low), close:Number(c.close)
    }));
    if (candles.some(c => ![c.open,c.high,c.low,c.close].every(Number.isFinite) ||
      c.high < Math.max(c.open,c.close) || c.low > Math.min(c.open,c.close) || c.high < c.low)) {
      return { signal:null, score:0, reason:"ข้อมูล OHLC ย้อนหลังไม่สมบูรณ์" };
    }

    const directions = candles.map(c => Math.sign(c.close-c.open));
    const bullish = directions.filter(v=>v>0).length;
    const bearish = directions.filter(v=>v<0).length;
    const higherHighs = candles[1].high > candles[0].high && candles[2].high > candles[1].high;
    const higherLows = candles[1].low > candles[0].low && candles[2].low > candles[1].low;
    const lowerHighs = candles[1].high < candles[0].high && candles[2].high < candles[1].high;
    const lowerLows = candles[1].low < candles[0].low && candles[2].low < candles[1].low;

    const tickPrices = this.ticks.map(t=>t.price);
    const steps = tickPrices.slice(1).map((v,i)=>v-tickPrices[i]);
    const up = steps.filter(v=>v>0).length, down = steps.filter(v=>v<0).length;
    const moving = up+down;
    const liveDirection = moving >= 4 && Math.max(up,down)/moving >= 0.65
      ? (up>down ? "CALL" : "PUT") : null;
    if (!liveDirection) return { signal:null, score:0, reason:"แรงราคา Tick สดยังไม่ยืนยันทิศทาง" };

    const last = candles[2];
    const body = Math.abs(last.close-last.open);
    const range = Math.max(last.high-last.low, Number.EPSILON);
    const upperWick = last.high-Math.max(last.open,last.close);
    const lowerWick = Math.min(last.open,last.close)-last.low;
    const bullishRejection = lowerWick > Math.max(body*1.5,range*0.35);
    const bearishRejection = upperWick > Math.max(body*1.5,range*0.35);

    let callScore = 0, putScore = 0;
    if (bullish >= 2) callScore++;
    if (bearish >= 2) putScore++;
    if (higherHighs && higherLows) callScore++;
    if (lowerHighs && lowerLows) putScore++;
    if (liveDirection === "CALL") callScore++;
    if (liveDirection === "PUT") putScore++;
    if (bullishRejection) callScore++;
    if (bearishRejection) putScore++;

    // Require at least two independent confirmations and live-tick agreement.
    if (liveDirection === "CALL" && callScore >= 2 && callScore-putScore >= 1)
      return { signal:"CALL", score:callScore, reason:`แท่งเขียว ${bullish}/3 · โครงสร้างราคา/ไส้เทียน · Tick สดยืนยันขึ้น` };
    if (liveDirection === "PUT" && putScore >= 2 && putScore-callScore >= 1)
      return { signal:"PUT", score:putScore, reason:`แท่งแดง ${bearish}/3 · โครงสร้างราคา/ไส้เทียน · Tick สดยืนยันลง` };
    return { signal:null, score:Math.max(callScore,putScore), reason:"แท่งย้อนหลังกับแรง Tick สดยังไม่สอดคล้องกัน" };
  }

  getState(nowMs = Date.now(), alertEvent = null) {
    const nowSec = Math.floor(nowMs/1000);
    const secInCandle = nowSec%60;
    const secLeft = 59-secInCandle;
    let phase="IDLE",phaseLabel="รอจังหวะท้ายแท่ง";
    if(this.activeSignal&&nowMs<this.activeSignal.expiresAt){
      phase="SIGNAL";phaseLabel=`สัญญาณ ${this.activeSignal.direction} (ค้าง 30s สำหรับแท่งถัดไป)`;
    } else if(secLeft>=1&&secLeft<=5){
      phase="SIGNAL_WINDOW";phaseLabel="5 วิสุดท้าย: ประเมินสัญญาณแท่งถัดไป";
    } else if(secLeft>=6&&secLeft<=10){
      phase="WATCH_WINDOW";phaseLabel="10 วิสุดท้าย: เฝ้าระวัง";
    }
    const holdRemainingSec=this.activeSignal&&nowMs<this.activeSignal.expiresAt
      ?Math.ceil((this.activeSignal.expiresAt-nowMs)/1000):0;
    return {phase,phaseLabel,secInCandle,secLeft,
      signal:this.activeSignal?this.activeSignal.direction:null,holdRemainingSec,
      currentCandle:this.currentCandle,historyCount:this.lastDecision?3:0,
      decision:this.lastDecision,alert:alertEvent,source:"APK_V1_THREE_CANDLE_PRICE_ACTION_ENGINE"};
  }
}
