const finite = value => Number.isFinite(Number(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * Broker Vision V2: one-shot decision from the first 25 seconds of the live M1 candle.
 * This module is intentionally independent from the legacy adaptive engine.
 */
export function evaluateCandleAt25({ candle, ticks, precision = 5 }) {
  const samples = Array.isArray(ticks) ? ticks.map(Number).filter(Number.isFinite) : [];
  const open = Number(candle?.open);
  const high = Math.max(Number(candle?.high), ...samples, Number(candle?.close));
  const low = Math.min(Number(candle?.low), ...samples, Number(candle?.close));
  const close = Number(candle?.close);
  const digits = Number.isInteger(Number(precision)) ? clamp(Number(precision), 0, 10) : 5;
  const tickSize = 10 ** -digits;
  const empty = {
    version: "2.0.0-candle-intelligence",
    decisionPointSecond: 25,
    order: "WAIT",
    candidate: "WAIT",
    status: "INSUFFICIENT_DATA",\n    historicalCandles: 0, candleCount: 1, currentCandleIncluded: true, target: "CURRENT_M1_CANDLE",
    reason: "ข้อมูล Tick หรือแท่งเทียนยังไม่เพียงพอ",
    sampleCount: samples.length,
    requiredTicks: 8,
    features: null,
    source: "BROKER_VISION_V2_CANDLE_INTELLIGENCE"
  };
  if (![open, high, low, close].every(Number.isFinite) || samples.length < 8) return empty;

  const range = Math.max(high - low, tickSize);
  const body = close - open;
  const bodyRatio = body / range;
  const upperWickRatio = (high - Math.max(open, close)) / range;
  const lowerWickRatio = (Math.min(open, close) - low) / range;
  const closeLocation = (close - low) / range;

  const changes = samples.slice(1).map((price, index) => price - samples[index]);
  const upTicks = changes.filter(change => change > 0).length;
  const downTicks = changes.filter(change => change < 0).length;
  const movingTicks = upTicks + downTicks;
  const tickBias = movingTicks ? (upTicks - downTicks) / movingTicks : 0;
  const netMove = samples.at(-1) - samples[0];
  const pathLength = changes.reduce((sum, change) => sum + Math.abs(change), 0);
  const pathEfficiency = pathLength ? Math.abs(netMove) / pathLength : 0;
  const netDirection = netMove > 0 ? "CALL" : netMove < 0 ? "PUT" : "WAIT";

  let openCrossings = 0;
  let previousSide = 0;
  for (const price of samples) {
    const side = Math.sign(price - open);
    if (side && previousSide && side !== previousSide) openCrossings++;
    if (side) previousSide = side;
  }

  const bullishCandle = body > 0 && closeLocation >= 0.68 && bodyRatio >= 0.22;
  const bearishCandle = body < 0 && closeLocation <= 0.32 && bodyRatio <= -0.22;
  const bullishWickReject = lowerWickRatio >= 0.48 && closeLocation >= 0.62;
  const bearishWickReject = upperWickRatio >= 0.48 && closeLocation <= 0.38;
  const bullishTicks = tickBias >= 0.30 && netDirection === "CALL" && pathEfficiency >= 0.35;
  const bearishTicks = tickBias <= -0.30 && netDirection === "PUT" && pathEfficiency >= 0.35;

  const callVotes = [bullishCandle, bullishWickReject, bullishTicks].filter(Boolean).length;
  const putVotes = [bearishCandle, bearishWickReject, bearishTicks].filter(Boolean).length;
  const chop = openCrossings >= 3;
  const indecisive = pathEfficiency < 0.22 || Math.abs(tickBias) < 0.12;
  const conflicting = callVotes > 0 && putVotes > 0;
  const order = !chop && !indecisive && !conflicting && callVotes >= 2 ? "CALL"
    : !chop && !indecisive && !conflicting && putVotes >= 2 ? "PUT" : "WAIT";

  const reason = order === "CALL" ? "แท่งเทียนและแรง Tick สนับสนุนทิศทางขึ้น"
    : order === "PUT" ? "แท่งเทียนและแรง Tick สนับสนุนทิศทางลง"
    : chop ? "ราคาแกว่งตัดราคาเปิดหลายครั้ง"
    : conflicting ? "สัญญาณแท่งเทียนและ Tick ขัดแย้งกัน"
    : indecisive ? "แรงและความต่อเนื่องของราคายังไม่ชัดเจน"
    : "หลักฐานยืนยันทิศทางยังไม่ถึงเกณฑ์";

  return {
    ...empty,
    order,
    candidate: order,
    status: order === "WAIT" ? "V2_DECISION_WAIT" : "V2_DECISION_READY",
    reason,
    sampleCount: samples.length,
    features: {
      open, high, low, close, range, body, bodyRatio,
      upperWickRatio, lowerWickRatio, closeLocation,
      upTicks, downTicks, tickBias, netMove, pathEfficiency,
      openCrossings, callVotes, putVotes,
      evidence: { bullishCandle, bearishCandle, bullishWickReject, bearishWickReject, bullishTicks, bearishTicks },
      guards: { chop, indecisive, conflicting }
    },
    source: "BROKER_VISION_V2_CANDLE_INTELLIGENCE"
  };
}
