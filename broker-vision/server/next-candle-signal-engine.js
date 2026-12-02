/**
 * Next Candle Signal Engine
 * Calculates all indicators directly from real APK 2-second micro-candles.
 * M1 is the target horizon; no M1-derived indicator values are used as substitutes.
 */

const finite = value => value !== null && value !== undefined && Number.isFinite(Number(value));

function ema(values, period) {
  if (values.length < period) return null;
  const alpha = 2 / (period + 1);
  let result = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (let i = period; i < values.length; i++) result = alpha * values[i] + (1 - alpha) * result;
  return result;
}

function rsi(values, period = 7) {
  if (values.length <= period) return null;
  const changes = values.slice(1).map((value, index) => value - values[index]);
  const recent = changes.slice(-period);
  const gains = recent.reduce((sum, value) => sum + Math.max(0, value), 0) / period;
  const losses = recent.reduce((sum, value) => sum + Math.max(0, -value), 0) / period;
  if (gains === 0 && losses === 0) return 50;
  if (losses === 0) return 100;
  return 100 - 100 / (1 + gains / losses);
}

/** Exported for deterministic unit tests and diagnostics. Input must be 2s OHLC bars. */
export function analyzeMicroCandles(inputBars) {
  const bars = (Array.isArray(inputBars) ? inputBars : [])
    .filter(bar => bar && [bar.open, bar.high, bar.low, bar.close].every(finite)
      && Number(bar.high) >= Math.max(Number(bar.open), Number(bar.close))
      && Number(bar.low) <= Math.min(Number(bar.open), Number(bar.close))
      && Number(bar.high) >= Number(bar.low))
    .slice(-60)
    .map(bar => ({ ...bar, open: Number(bar.open), high: Number(bar.high),
      low: Number(bar.low), close: Number(bar.close) }));

  const closes = bars.map(bar => bar.close);
  const requiredBars = 26;
  if (bars.length < requiredBars) {
    return { status: "WARMUP", timeframe: "2s", source: "APK_REAL_TICK_MICRO2S",
      bars: bars.length, requiredBars, indicators: null, votes: null, direction: "WAIT",
      reason: `กำลังสะสมแท่ง 2 วินาที ${bars.length}/${requiredBars}` };
  }

  const ema5 = ema(closes, 5);
  const ema9 = ema(closes, 9);
  const ema21 = ema(closes, 21);
  const rsi7 = rsi(closes, 7);

  const macdSeries = [];
  for (let i = 0; i < closes.length; i++) {
    const sample = closes.slice(0, i + 1);
    const fast = ema(sample, 5);
    const slow = ema(sample, 13);
    if (fast !== null && slow !== null) macdSeries.push(fast - slow);
  }
  const macd = macdSeries.at(-1) ?? null;
  const macdSignal = ema(macdSeries, 4);
  const macdPrevious = macdSeries.length >= 2 ? macdSeries.at(-2) : null;
  const macdHistogram = macd !== null && macdSignal !== null ? macd - macdSignal : null;

  const bbWindow = closes.slice(-14);
  const bbMiddle = bbWindow.reduce((sum, value) => sum + value, 0) / bbWindow.length;
  const variance = bbWindow.reduce((sum, value) => sum + (value - bbMiddle) ** 2, 0) / bbWindow.length;
  const bbDeviation = Math.sqrt(variance);
  const bollinger = { middle: bbMiddle, upper: bbMiddle + 2 * bbDeviation,
    lower: bbMiddle - 2 * bbDeviation };
  const last = bars.at(-1);
  const recent = bars.slice(-3);
  const recentMomentum = recent.length >= 2 ? recent.at(-1).close - recent[0].open : 0;

  const callVotes = {
    emaTrend: ema5 > ema9 && ema9 > ema21,
    emaPosition: last.close > ema5 && last.close > ema21,
    rsiMomentum: rsi7 >= 52 && rsi7 <= 75,
    macdMomentum: macd !== null && macdSignal !== null && macd > macdSignal && macdHistogram > 0
      && (macdPrevious === null || macd >= macdPrevious),
    bollingerMomentum: last.close > bollinger.middle && recentMomentum > 0
  };
  const putVotes = {
    emaTrend: ema5 < ema9 && ema9 < ema21,
    emaPosition: last.close < ema5 && last.close < ema21,
    rsiMomentum: rsi7 <= 48 && rsi7 >= 25,
    macdMomentum: macd !== null && macdSignal !== null && macd < macdSignal && macdHistogram < 0
      && (macdPrevious === null || macd <= macdPrevious),
    bollingerMomentum: last.close < bollinger.middle && recentMomentum < 0
  };
  const callScore = Object.values(callVotes).filter(Boolean).length;
  const putScore = Object.values(putVotes).filter(Boolean).length;
  const direction = callScore >= 4 && callScore - putScore >= 3 ? "CALL"
    : putScore >= 4 && putScore - callScore >= 3 ? "PUT" : "WAIT";

  return {
    status: "READY", timeframe: "2s", source: "APK_REAL_TICK_MICRO2S",
    bars: bars.length, requiredBars,
    indicators: { ema5, ema9, ema21, rsi7, macd, macdSignal, macdHistogram, bollinger },
    votes: { call: callVotes, put: putVotes, callScore, putScore, requiredScore: 4 },
    direction,
    reason: direction === "CALL" ? "อินดิเคเตอร์ 2s สนับสนุนแรงซื้ออย่างน้อย 4 ใน 5 เงื่อนไข"
      : direction === "PUT" ? "อินดิเคเตอร์ 2s สนับสนุนแรงขายอย่างน้อย 4 ใน 5 เงื่อนไข"
      : "อินดิเคเตอร์ 2s ยังไม่ยืนยันไปในทิศทางเดียวกัน"
  };
}

export class NextCandleSignalEngine {
  constructor() {
    this.candles = [];
    this.currentCandle = null;
    this.ticks = [];
    this.rawTicks = [];
    this.microCandles = [];
    this.currentMicroCandle = null;
    this.activeSignal = null;
    this.lastWatchBucket = null;
  }

  onPriceTick(price, timestampMs = Date.now(), _marketAnalysis = null, pricePrecision = null) {
    const p = Number(price), ts = Number(timestampMs);
    if (!Number.isFinite(p) || p <= 0 || !Number.isFinite(ts) || ts <= 0)
      return this.getState(Number.isFinite(ts) ? ts : Date.now());

    const sec = Math.floor(ts / 1000);
    const start = Math.floor(sec / 60) * 60;
    const secIn = sec % 60;
    const secLeft = 59 - secIn;

    if (!this.currentCandle || start > this.currentCandle.startSec) {
      if (this.currentCandle) {
        this.candles.push({ ...this.currentCandle, closed: true });
        if (this.candles.length > 20) this.candles.shift();
      }
      this.currentCandle = { startSec: start, open: p, high: p, low: p, close: p, ticks: 1 };
      this.pricePrecision = pricePrecision !== null && pricePrecision !== undefined && Number.isInteger(Number(pricePrecision))
        ? Math.max(1, Math.min(10, Number(pricePrecision))) : null;
      this.ticks = [];
      this.lastWatchBucket = null;
    } else if (start === this.currentCandle.startSec) {
      this.currentCandle.high = Math.max(this.currentCandle.high, p);
      this.currentCandle.low = Math.min(this.currentCandle.low, p);
      this.currentCandle.close = p;
      this.currentCandle.ticks++;
      if (pricePrecision !== null && pricePrecision !== undefined && Number.isInteger(Number(pricePrecision)))
        this.pricePrecision = Math.max(this.pricePrecision || 1, Math.max(1, Math.min(10, Number(pricePrecision))));
    } else {
      return this.getState(ts); // Ignore stale M1 ticks.
    }

    this.ticks.push({ price: p, ts });
    if (this.ticks.length > 300) this.ticks.shift();
    this.rawTicks.push({ price: p, timestampMs: ts });
    const rawCutoff = (start - 120) * 1000;
    this.rawTicks = this.rawTicks.filter(tick => tick.timestampMs >= rawCutoff);

    // Aggregate only actual APK ticks into aligned 2-second OHLC bars.
    const bucket = Math.floor(sec / 2) * 2;
    if (!this.currentMicroCandle || bucket > this.currentMicroCandle.bucketStartSec) {
      if (this.currentMicroCandle)
        this.microCandles.push({ ...this.currentMicroCandle, closed: true });
      this.currentMicroCandle = { bucketStartSec: bucket, startTimeMs: bucket * 1000,
        open: p, high: p, low: p, close: p, tickCount: 1, closed: false };
    } else if (bucket === this.currentMicroCandle.bucketStartSec) {
      const micro = this.currentMicroCandle;
      micro.high = Math.max(micro.high, p);
      micro.low = Math.min(micro.low, p);
      micro.close = p;
      micro.tickCount++;
    }

    // Do not synthesize empty 2-second buckets; retain a rolling two-minute window.
    const oldest = start - 120;
    this.microCandles = this.microCandles.filter(bar => bar.bucketStartSec >= oldest);
    if (this.currentMicroCandle && this.currentMicroCandle.bucketStartSec < oldest)
      this.currentMicroCandle = null;

    if (this.activeSignal && ts >= this.activeSignal.expiresAt) this.activeSignal = null;
    let alert = null;
    if (secLeft >= 1 && secLeft <= 5 && !this.activeSignal) {
      const decision = this.evaluateForNextCandle();
      if (decision === "CALL" || decision === "PUT") {
        this.activeSignal = { direction: decision, issuedAt: ts, expiresAt: ts + 30000,
          targetCandleStartSec: start + 60 };
        alert = { type: "SIGNAL", direction: decision, target: "NEXT_CANDLE",
          sound: true, light: true, vibrate: true };
      }
    } else if (secLeft >= 6 && secLeft <= 10 && !this.activeSignal) {
      const key = `${start}_WATCH`;
      if (this.lastWatchBucket !== key) {
        this.lastWatchBucket = key;
        alert = { type: "WATCH", direction: null, target: "NEXT_CANDLE",
          sound: true, light: true, vibrate: false };
      }
    }
    return this.getState(ts, alert);
  }

  getMicroCandlesForWindow() {
    const bars = [...this.microCandles];
    if (this.currentMicroCandle) bars.push({ ...this.currentMicroCandle, closed: false });
    const start = this.currentCandle?.startSec ?? Math.floor(Date.now() / 60000) * 60;
    return bars.filter(bar => bar.bucketStartSec >= start - 120 && bar.bucketStartSec < start + 60)
      .sort((a, b) => a.bucketStartSec - b.bucketStartSec);
  }

  getMicroIndicatorAnalysis() {
    return analyzeMicroCandles(this.getMicroCandlesForWindow());
  }

  evaluateForNextCandle() {
    const analysis = this.getMicroIndicatorAnalysis();
    return analysis.status === "READY" ? analysis.direction : null;
  }

  getState(nowMs = Date.now(), alertEvent = null) {
    if (this.activeSignal && nowMs >= this.activeSignal.expiresAt) this.activeSignal = null;
    const sec = Math.floor(nowMs / 1000);
    const secIn = sec % 60;
    const secLeft = 59 - secIn;
    let phase = "IDLE", phaseLabel = "รอจังหวะท้ายแท่ง";
    if (this.activeSignal && nowMs < this.activeSignal.expiresAt) {
      phase = "SIGNAL";
      phaseLabel = `สัญญาณ ${this.activeSignal.direction} (ค้าง 30s สำหรับแท่งถัดไป)`;
    } else if (secLeft >= 1 && secLeft <= 5) {
      phase = "SIGNAL_WINDOW";
      phaseLabel = "5 วิสุดท้าย: ออกสัญญาณเข้าแท่งถัดไป";
    } else if (secLeft >= 6 && secLeft <= 10) {
      phase = "WATCH_WINDOW";
      phaseLabel = "10 วิสุดท้าย: เฝ้าระวัง";
    }

    const bars = this.getMicroCandlesForWindow();
    const recentMicro2s = bars.slice(-5).map(bar => ({ bucketStartSec: bar.bucketStartSec,
      open: bar.open, high: bar.high, low: bar.low, close: bar.close,
      tickCount: bar.tickCount, closed: bar.closed }));
    const microAnalysis = this.getMicroIndicatorAnalysis();
    return {
      phase, phaseLabel, secInCandle: secIn, secLeft,
      signal: this.activeSignal ? this.activeSignal.direction : null,
      holdRemainingSec: this.activeSignal && nowMs < this.activeSignal.expiresAt
        ? Math.ceil((this.activeSignal.expiresAt - nowMs) / 1000) : 0,
      currentCandle: this.currentCandle, historyCount: this.candles.length,
      alert: alertEvent, micro2sCount: bars.length, recentMicro2s,
      tickCount: this.ticks.length,
      rawTickCount: this.rawTicks.length,
      averageLast3: this.ticks.length >= 3
        ? this.ticks.slice(-3).reduce((sum, tick) => sum + tick.price, 0) / 3 : null,
      microAnalysis,
      source: "APK_V1_REAL_TICK_M1_PLUS_MICRO2S_INDICATORS_NEXT_M1"
    };
  }
}
