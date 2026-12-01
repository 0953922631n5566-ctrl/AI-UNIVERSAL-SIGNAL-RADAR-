/**
 * Next M1 Candle Signal Engine.
 * Uses only timestamped numeric prices supplied by APK V1.
 * WATCH: 6-10 seconds remaining. SIGNAL: 1-5 seconds remaining.
 */
export class NextCandleSignalEngine {
  constructor() {
    this.candles = [];
    this.currentCandle = null;
    this.ticks = [];
    this.activeSignal = null;
    this.lastWatchBucket = null;
    this.lastSignalCandle = null;
  }

  onPriceTick(price, timestampMs = Date.now()) {
    const value = Number(price);
    const ts = Number(timestampMs);
    if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(ts)) return this.getState(ts);

    const nowSec = Math.floor(ts / 1000);
    const candleStartSec = Math.floor(nowSec / 60) * 60;
    const elapsedSec = nowSec % 60;
    const secLeft = 60 - elapsedSec;

    if (!this.currentCandle || this.currentCandle.startSec !== candleStartSec) {
      if (this.currentCandle) {
        this.candles.push({ ...this.currentCandle });
        if (this.candles.length > 20) this.candles.shift();
      }
      this.currentCandle = { startSec: candleStartSec, open: value, high: value, low: value, close: value };
      this.ticks = [];
      this.lastWatchBucket = null;
    } else {
      this.currentCandle.high = Math.max(this.currentCandle.high, value);
      this.currentCandle.low = Math.min(this.currentCandle.low, value);
      this.currentCandle.close = value;
    }

    this.ticks.push({ price: value, ts });
    if (this.ticks.length > 30) this.ticks.shift();

    if (this.activeSignal && ts >= this.activeSignal.expiresAt) this.activeSignal = null;

    let alertEvent = null;
    const watchWindow = secLeft >= 6 && secLeft <= 10;
    const signalWindow = secLeft >= 1 && secLeft <= 5;

    if (signalWindow && this.lastSignalCandle !== candleStartSec && !this.activeSignal) {
      const direction = this.evaluateForNextCandle();
      if (direction === "CALL" || direction === "PUT") {
        this.lastSignalCandle = candleStartSec;
        this.activeSignal = {
          direction,
          issuedAt: ts,
          expiresAt: ts + 30000,
          targetCandleStartSec: candleStartSec + 60
        };
        alertEvent = { type: "SIGNAL", direction, sound: true, light: true, vibrate: true };
      }
    } else if (watchWindow && !this.activeSignal) {
      const key = String(candleStartSec);
      if (this.lastWatchBucket !== key) {
        this.lastWatchBucket = key;
        alertEvent = { type: "WATCH", direction: null, sound: true, light: true, vibrate: false };
      }
    }

    return this.getState(ts, alertEvent);
  }

  evaluateForNextCandle() {
    const cur = this.currentCandle;
    if (!cur || this.ticks.length < 2) return null;

    const recentTicks = this.ticks.slice(-3);
    const avg3Ticks = recentTicks.reduce((sum, tick) => sum + tick.price, 0) / recentTicks.length;
    const prevPrice = this.ticks[this.ticks.length - 2].price;
    const diffFromOpen = cur.close - cur.open;
    const swingRange = Math.max(cur.high - cur.low, 0.00001);

    const prev1 = this.candles.length >= 1 ? this.candles[this.candles.length - 1] : null;
    const prev2 = this.candles.length >= 2 ? this.candles[this.candles.length - 2] : null;
    const prev1Dir = prev1 ? Math.sign(prev1.close - prev1.open) : 0;
    const prev2Dir = prev2 ? Math.sign(prev2.close - prev2.open) : 0;
    const twoPrevSameStrong = prev1Dir !== 0 && prev1Dir === prev2Dir;

    const rawCall = cur.close > cur.open && avg3Ticks >= cur.open;
    const pullBackTooDeepForCall = cur.close < prevPrice &&
      (cur.high - cur.close) > 0.65 * Math.max(cur.high - cur.open, 0.00001);
    const weakFollowAfterRunUp = twoPrevSameStrong && prev1Dir > 0 &&
      Math.abs(diffFromOpen) / swingRange < 0.25;
    if (rawCall && !pullBackTooDeepForCall && !weakFollowAfterRunUp) return "CALL";

    const rawPut = cur.close < cur.open && avg3Ticks <= cur.open;
    const bounceTooDeepForPut = cur.close > prevPrice &&
      (cur.close - cur.low) > 0.65 * Math.max(cur.open - cur.low, 0.00001);
    const weakFollowAfterRunDown = twoPrevSameStrong && prev1Dir < 0 &&
      Math.abs(diffFromOpen) / swingRange < 0.25;
    if (rawPut && !bounceTooDeepForPut && !weakFollowAfterRunDown) return "PUT";

    return null;
  }

  getState(nowMs = Date.now(), alertEvent = null) {
    if (this.activeSignal && nowMs >= this.activeSignal.expiresAt) this.activeSignal = null;
    const nowSec = Math.floor(nowMs / 1000);
    const secInCandle = nowSec % 60;
    const secLeft = 60 - secInCandle;
    let phase = "IDLE";
    let phaseLabel = "รอจังหวะท้ายแท่ง";
    if (this.activeSignal) {
      phase = "SIGNAL";
      phaseLabel = `สัญญาณ ${this.activeSignal.direction} (ค้าง 30 วินาที)`;
    } else if (secLeft >= 1 && secLeft <= 5) {
      phase = "SIGNAL_WINDOW";
      phaseLabel = "5 วินาทีสุดท้าย: วิเคราะห์แท่งถัดไป";
    } else if (secLeft >= 6 && secLeft <= 10) {
      phase = "WATCH_WINDOW";
      phaseLabel = "10 วินาทีสุดท้าย: เฝ้าระวัง";
    }
    const holdRemainingSec = this.activeSignal
      ? Math.max(0, Math.ceil((this.activeSignal.expiresAt - nowMs) / 1000)) : 0;
    return {
      phase, phaseLabel, secInCandle, secLeft,
      signal: this.activeSignal?.direction || null,
      holdRemainingSec,
      issuedAt: this.activeSignal?.issuedAt || null,
      expiresAt: this.activeSignal?.expiresAt || null,
      targetCandleStartSec: this.activeSignal?.targetCandleStartSec || null,
      currentCandle: this.currentCandle ? { ...this.currentCandle } : null,
      historyCount: this.candles.length,
      alert: alertEvent
    };
  }
}
