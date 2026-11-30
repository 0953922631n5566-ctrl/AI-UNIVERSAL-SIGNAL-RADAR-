const finite = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * Interprets APK V1's pixel-derived candle geometry inside the user's yellow ROI.
 * Coordinates are screen pixels (Y grows downward); normalized values are relative only,
 * not broker prices. This module never fabricates OHLC price values.
 */
export function analyzeVisualCandles(rawCandles, region = {}, capturedAt = Date.now()) {
  const source = Array.isArray(rawCandles) ? rawCandles : [];
  const candles = source.slice(-100).map((candle, index) => {
    if (!candle || !["GREEN", "RED"].includes(String(candle.color || "").toUpperCase())) return null;
    const x = Number(candle.x);
    const highY = Number(candle.highY);
    const lowY = Number(candle.lowY);
    const bodyTopY = Number(candle.bodyTopY);
    const bodyBottomY = Number(candle.bodyBottomY);
    if (![x, highY, lowY, bodyTopY, bodyBottomY].every(Number.isFinite) ||
        lowY < highY || bodyBottomY < bodyTopY) return null;
    const range = Math.max(1, lowY - highY);
    const body = clamp(Number(candle.bodyHeight) + 1 || bodyBottomY - bodyTopY + 1, 1, range);
    const upperWick = Math.max(0, bodyTopY - highY);
    const lowerWick = Math.max(0, lowY - bodyBottomY);
    const direction = String(candle.color).toUpperCase() === "GREEN" ? "CALL" : "PUT";
    const openY = finite(candle.openY) ? Number(candle.openY) : (direction === "CALL" ? bodyBottomY : bodyTopY);
    const closeY = finite(candle.closeY) ? Number(candle.closeY) : (direction === "CALL" ? bodyTopY : bodyBottomY);
    return { index, x, direction, highY, lowY, openY, closeY, body, range,
      upperWick, lowerWick, bodyRatio: body / range };
  }).filter(Boolean).sort((a, b) => a.x - b.x);

  const regionTop = finite(region.top) ? Number(region.top) : 0;
  const regionBottom = finite(region.bottom) ? Number(region.bottom) : Math.max(...candles.map(c => c.lowY), 1);
  const regionHeight = Math.max(1, regionBottom - regionTop);
  const last = candles.at(-1);
  if (candles.length < 3) {
    return { status: "INSUFFICIENT_CANDLES", source: "APK_V1_CANDLE_ROI_PIXELS",
      candleCount: candles.length, requiredCandles: 3, trend: "UNKNOWN", momentum: "UNKNOWN",
      candidate: "WAIT", confidence: 0, pattern: "NOT_ENOUGH_VISIBLE_CANDLES",
      capturedAt: new Date(Number(capturedAt)).toISOString() };
  }

  const directions = candles.map(c => c.direction);
  const up = directions.filter(d => d === "CALL").length;
  const down = directions.length - up;
  const recent = candles.slice(-5);
  const recentUp = recent.filter(c => c.direction === "CALL").length;
  const recentDown = recent.length - recentUp;
  const firstClose = candles[0].closeY;
  const lastClose = last.closeY;
  const rise = (firstClose - lastClose) / regionHeight;
  const consistency = Math.max(up, down) / candles.length;
  const recentConsistency = Math.max(recentUp, recentDown) / recent.length;
  const upperDominant = last.upperWick > last.body * 1.35 && last.upperWick > last.lowerWick * 1.2;
  const lowerDominant = last.lowerWick > last.body * 1.35 && last.lowerWick > last.upperWick * 1.2;
  const trend = rise > 0.035 && consistency >= 0.55 ? "UP"
    : rise < -0.035 && consistency >= 0.55 ? "DOWN" : "SIDEWAYS";
  const momentum = recentUp >= 4 ? "BULLISH" : recentDown >= 4 ? "BEARISH" : "MIXED";
  let pattern = "MIXED_CANDLE_FLOW";
  if (lowerDominant) pattern = "BULLISH_LOWER_WICK_REJECTION";
  else if (upperDominant) pattern = "BEARISH_UPPER_WICK_REJECTION";
  else if (trend === "UP" && momentum === "BULLISH") pattern = "BULLISH_TREND_CONTINUATION";
  else if (trend === "DOWN" && momentum === "BEARISH") pattern = "BEARISH_TREND_CONTINUATION";
  else if (trend === "SIDEWAYS") pattern = "SIDEWAYS_CONSOLIDATION";

  let candidate = "WAIT";
  if (trend === "UP" && momentum === "BULLISH" && !upperDominant && recentConsistency >= 0.6) candidate = "CALL";
  if (trend === "DOWN" && momentum === "BEARISH" && !lowerDominant && recentConsistency >= 0.6) candidate = "PUT";
  if (lowerDominant && trend !== "DOWN") candidate = "CALL";
  if (upperDominant && trend !== "UP") candidate = "PUT";

  const agreement = Math.max(recentUp, recentDown) / recent.length;
  const distanceScore = clamp(Math.abs(rise) / 0.12, 0, 1);
  const wickPenalty = (upperDominant || lowerDominant) ? 0.08 : 0;
  const confidence = candidate === "WAIT" ? Math.round(25 + agreement * 25)
    : Math.round(clamp(agreement * 55 + distanceScore * 35 + 10 - wickPenalty * 100, 0, 95));
  return {
    status: "READY", source: "APK_V1_CANDLE_ROI_PIXELS", candleCount: candles.length,
    region: { top: regionTop, bottom: regionBottom, height: regionHeight },
    upCandles: up, downCandles: down, directionalConsistency: Math.round(consistency * 100),
    trend, momentum, pattern, candidate, confidence,
    wickRejection: lowerDominant ? "LOWER_WICK_BUY_REJECTION" : upperDominant ? "UPPER_WICK_SELL_REJECTION" : "NONE",
    lastCandle: { direction: last.direction, bodyRatio: Number(last.bodyRatio.toFixed(3)),
      upperWickRatio: Number((last.upperWick / last.range).toFixed(3)),
      lowerWickRatio: Number((last.lowerWick / last.range).toFixed(3)) },
    capturedAt: new Date(Number(capturedAt)).toISOString()
  };
}
