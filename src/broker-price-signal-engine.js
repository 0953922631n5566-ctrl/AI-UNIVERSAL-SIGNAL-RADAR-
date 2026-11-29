/**
 * UNIVERSAL BROKER VISION — APK PRICE-ONLY M1 TIMING ENGINE
 * Uses only timestamped prices captured by the Android APK. No external market feed.
 */
class BrokerPriceSignalEngine {
  constructor({
    candleDurationMs = 60_000,
    watchFromSec = 10,
    signalFromSec = 5,
    signalHoldMs = 30_000,
    maxOrderTickAgeMs = 5_000,
  } = {}) {
    this.config = { candleDurationMs, watchFromSec, signalFromSec, signalHoldMs, maxOrderTickAgeMs };
    this.candle = null;
    this.heldSignal = null;
    this.lastTickAtMs = 0;
  }

  recordTick(price, timestampMs, receivedAtMs = Date.now()) {
    const value = Number(price);
    const stamp = Number(timestampMs);
    if (!Number.isFinite(value) || value <= 0) throw new Error("Invalid APK price");
    if (!Number.isFinite(stamp) || stamp <= 0) throw new Error("Invalid APK timestamp");

    const bucketStart = Math.floor(stamp / this.config.candleDurationMs) * this.config.candleDurationMs;
    if (!this.candle || this.candle.bucketStart !== bucketStart) {
      this.candle = {
        bucketStart, open: value, high: value, low: value, close: value,
        ticks: [value], signalSent: false,
      };
    } else if (stamp >= this.candle.lastTimestampMs) {
      this.candle.high = Math.max(this.candle.high, value);
      this.candle.low = Math.min(this.candle.low, value);
      this.candle.close = value;
      this.candle.ticks.push(value);
      if (this.candle.ticks.length > 600) this.candle.ticks.shift();
    } else {
      return this.getState(receivedAtMs);
    }
    this.candle.lastTimestampMs = stamp;
    this.lastTickAtMs = receivedAtMs;
    return this.getState(receivedAtMs);
  }

  evaluateDirection() {
    const c = this.candle;
    if (!c || c.ticks.length < 2) return null;
    const recent = c.ticks.slice(-3);
    const average = recent.reduce((sum, value) => sum + value, 0) / recent.length;
    const delta = c.close - c.open;
    if (delta > 0 && c.close >= average) {
      return { color: "GREEN", order: "CALL", label: "เขียว", reason: "ราคาปัจจุบันสูงกว่าราคาเปิดและยังรักษาแรงขึ้นช่วงท้ายแท่ง" };
    }
    if (delta < 0 && c.close <= average) {
      return { color: "RED", order: "PUT", label: "แดง", reason: "ราคาปัจจุบันต่ำกว่าราคาเปิดและยังรักษาแรงลงช่วงท้ายแท่ง" };
    }
    const momentum = c.ticks.at(-1) - c.ticks.at(-2);
    if (momentum > 0) return { color: "GREEN", order: "CALL", label: "เขียว", reason: "ราคาเปิดแท่งยังไม่ชัด แต่ tick ล่าสุดมีแรงขึ้น" };
    if (momentum < 0) return { color: "RED", order: "PUT", label: "แดง", reason: "ราคาเปิดแท่งยังไม่ชัด แต่ tick ล่าสุดมีแรงลง" };
    return null;
  }

  getState(nowMs = Date.now()) {
    const c = this.candle;
    if (!c) return {
      mode: "IDLE", signal: "STANDBY", watchScreen: false,
      screenNotice: "รอรับราคาจริงจาก APK", remainingSecInCandle: null,
      signalExpiresAt: null, signalRemainingSec: 0, candle: null,
    };

    const elapsed = Math.max(0, nowMs - c.bucketStart);
    const remainingMs = Math.max(0, this.config.candleDurationMs - elapsed);
    const remainingSec = Math.ceil(remainingMs / 1000);
    const tickAgeMs = Math.max(0, nowMs - this.lastTickAtMs);

    if (this.heldSignal && nowMs >= this.heldSignal.expiresAtMs) this.heldSignal = null;

    // Evaluate once per M1 candle, only with a very recent APK reading.
    if (
      !this.heldSignal && !c.signalSent && remainingSec > 0 &&
      remainingSec <= this.config.signalFromSec &&
      tickAgeMs <= this.config.maxOrderTickAgeMs
    ) {
      const direction = this.evaluateDirection();
      c.signalSent = true;
      if (direction) {
        this.heldSignal = {
          ...direction, triggeredPrice: c.close, triggeredAtMs: nowMs,
          expiresAtMs: nowMs + this.config.signalHoldMs, candleOpen: c.open,
        };
      }
    }

    const active = this.heldSignal && nowMs < this.heldSignal.expiresAtMs ? this.heldSignal : null;
    const signalRemainingSec = active ? Math.ceil((active.expiresAtMs - nowMs) / 1000) : 0;
    let mode = "IDLE";
    let signal = "STANDBY";
    let watchScreen = false;
    let screenNotice = "รอจังหวะท้ายแท่ง M1";

    if (active) {
      mode = "ORDER_SIGNAL";
      signal = active.order;
      screenNotice = `สัญญาณ ORDER: ${active.label} (${active.order}) — ค้างอีก ${signalRemainingSec} วินาที`;
    } else if (remainingSec > this.config.signalFromSec && remainingSec <= this.config.watchFromSec) {
      mode = "WATCH_SCREEN";
      watchScreen = true;
      screenNotice = `เฝ้าระวังหน้าจอ — เหลือเวลาท้ายแท่ง ${remainingSec} วินาที`;
    } else if (remainingSec > 0 && remainingSec <= this.config.signalFromSec) {
      mode = "WAITING_FOR_DIRECTION";
      screenNotice = tickAgeMs > this.config.maxOrderTickAgeMs
        ? "รอราคา APK ล่าสุดก่อนยืนยันสัญญาณ"
        : "ทิศทางยังไม่ชัด — งดออก CALL/PUT";
    }

    return {
      mode, signal, watchScreen, screenNotice, remainingSecInCandle: remainingSec,
      signal: active ? active.order : "STANDBY",
      order: active ? active.order : null,
      color: active ? active.color : null,
      reason: active ? active.reason : screenNotice,
      signalTriggeredPrice: active ? active.triggeredPrice : null,
      signalTriggeredAt: active ? new Date(active.triggeredAtMs).toISOString() : null,
      signalExpiresAt: active ? new Date(active.expiresAtMs).toISOString() : null,
      signalRemainingSec,
      tickAgeMs,
      candle: {
        bucketStart: c.bucketStart, open: c.open, high: c.high, low: c.low,
        close: c.close, tickCount: c.ticks.length,
      },
    };
  }
}

module.exports = { BrokerPriceSignalEngine };
