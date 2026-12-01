const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function ema(values, period) {
  if (values.length < period) return null;
  const alpha = 2 / (period + 1);
  let out = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < values.length; i++) out = alpha * values[i] + (1 - alpha) * out;
  return out;
}

/**
 * Experimental independent predictor.
 * Context = latest 10 CLOSED APK-derived M1 candles; trigger = current live APK ticks.
 * No external feed, screenshot pixels, broker execution, or changes to AdaptiveM1Engine.
 */
export class RollingTenCandleEngine {
  evaluate({ closedCandles, ticks, price, precision = 5 }) {
    const bars = (Array.isArray(closedCandles) ? closedCandles : []).filter(c =>
      c && [c.open, c.high, c.low, c.close].every(finite) &&
      Number(c.high) >= Math.max(Number(c.open), Number(c.close)) &&
      Number(c.low) <= Math.min(Number(c.open), Number(c.close)) &&
      Number(c.high) >= Number(c.low)
    ).slice(-10).map(c => ({
      open: Number(c.open), high: Number(c.high), low: Number(c.low), close: Number(c.close)
    }));
    const liveTicks = (Array.isArray(ticks) ? ticks : []).filter(v => finite(v) && Number(v) > 0).map(Number);
    const digits = clamp(Math.round(Number(precision) || 5), 1, 10);
    const tick = 10 ** -digits;
    if (bars.length < 10) return {
      engine: "ROLLING_10_CLOSED_M1_PLUS_LIVE_APK_TICKS",
      status: "WARMING_UP", order: "WAIT", candidate: "WAIT",
      reason: `กำลังสะสมแท่ง M1 ที่ปิดแล้ว ${bars.length}/10 แท่ง`,
      historicalCandles: bars.length, requiredCandles: 10, liveTicks: liveTicks.length,
      target: "NEXT_M1_CANDLE"
    };
    if (liveTicks.length < 5 || !finite(price) || Number(price) <= 0) return {
      engine: "ROLLING_10_CLOSED_M1_PLUS_LIVE_APK_TICKS",
      status: "WAITING_FOR_LIVE_CONFIRMATION", order: "WAIT", candidate: "WAIT",
      reason: "มีข้อมูลย้อนหลังครบ 10 แท่งแล้ว แต่รอ Tick สดอย่างน้อย 5 จุด",
      historicalCandles: 10, requiredCandles: 10, liveTicks: liveTicks.length,
      requiredTicks: 5, target: "NEXT_M1_CANDLE"
    };

    const closes = bars.map(b => b.close);
    const e3 = ema(closes, 3), e8 = ema(closes, 8);
    const last = bars.at(-1), prior = bars.slice(0, -1);
    const net5 = closes.at(-1) - closes.at(-4);
    const net10 = closes.at(-1) - closes[0];
    const slope = net10 > tick ? "CALL" : net10 < -tick ? "PUT" : "WAIT";
    const emaTrend = e3 > e8 + tick ? "CALL" : e3 < e8 - tick ? "PUT" : "WAIT";
    const body = last.close - last.open;
    const range = Math.max(last.high - last.low, tick);
    const closeLocation = (last.close - last.low) / range;
    const candlePressure = closeLocation >= 0.65 ? "CALL" : closeLocation <= 0.35 ? "PUT" : "WAIT";
    const upperWick = last.high - Math.max(last.open, last.close);
    const lowerWick = Math.min(last.open, last.close) - last.low;
    const wickRejection = lowerWick > Math.max(Math.abs(body) * 1.5, tick * 2) && lowerWick > upperWick ? "CALL"
      : upperWick > Math.max(Math.abs(body) * 1.5, tick * 2) && upperWick > lowerWick ? "PUT" : "WAIT";
    const recentHigh = Math.max(...prior.slice(-5).map(b => b.high));
    const recentLow = Math.min(...prior.slice(-5).map(b => b.low));
    const live = Number(price);
    const breakout = live > recentHigh + tick ? "CALL" : live < recentLow - tick ? "PUT" : "WAIT";
    const tickStart = liveTicks.at(-5), tickEnd = liveTicks.at(-1);
    const tickMove = tickEnd - tickStart;
    const steps = liveTicks.slice(-5).slice(1).map((v, i) => v - liveTicks.slice(-5)[i]);
    const ups = steps.filter(v => v > 0).length, downs = steps.filter(v => v < 0).length;
    const tickDirection = Math.abs(tickMove) >= tick * 1.5 && Math.max(ups, downs) >= 3
      ? (tickMove > 0 ? "CALL" : "PUT") : "WAIT";
    const votes = { slope, emaTrend, candlePressure, wickRejection, breakout, tickDirection };
    let call = 0, put = 0;
    for (const vote of Object.values(votes)) {
      if (vote === "CALL") call++;
      if (vote === "PUT") put++;
    }
    const total = call + put;
    const candidate = call > put ? "CALL" : put > call ? "PUT" : "WAIT";
    const confidence = total ? Math.max(call, put) / total : 0;
    const opposingWick = wickRejection !== "WAIT" && candidate !== "WAIT" && wickRejection !== candidate;
    const alignedLive = tickDirection === candidate;
    const passed = candidate !== "WAIT" && Math.max(call, put) >= 3 &&
      confidence >= 0.60 && alignedLive && !opposingWick;
    const order = passed ? candidate : "WAIT";
    return {
      engine: "ROLLING_10_CLOSED_M1_PLUS_LIVE_APK_TICKS",
      status: order === "WAIT" ? "WAITING_FOR_TEN_CANDLE_CONSENSUS" : "TEN_CANDLE_CONFIRMED_ORDER",
      order, candidate, color: order === "CALL" ? "GREEN" : order === "PUT" ? "RED" : "OFF",
      label: order === "CALL" ? "เขียว" : order === "PUT" ? "แดง" : "รอยืนยัน",
      reason: order === "WAIT" ? "ข้อมูล 10 แท่งพร้อมแล้ว แต่แรง Tick/คะแนนยังไม่ยืนยันตรงกัน"
        : `ข้อมูลย้อนหลัง 10 แท่งและ Tick สดยืนยัน ${order} สำหรับแท่ง M1 ถัดไป`,
      historicalCandles: 10, liveTicks: liveTicks.length, requiredTicks: 5,
      scoreCall: call, scorePut: put, confidence: Number((confidence * 100).toFixed(1)),
      votes, indicators: { ema3: e3, ema8: e8, net5, net10, recentHigh, recentLow,
        closeLocation, upperWick, lowerWick, tickMove, upTicks: ups, downTicks: downs },
      target: "NEXT_M1_CANDLE", source: "APK_V1_PRICE_DERIVED_M1"
    };
  }
}
