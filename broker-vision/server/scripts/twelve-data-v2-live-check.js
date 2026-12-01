import { evaluateCandleAt25 } from "../candle-intelligence-v2.js";

const keys = [
  process.env.TWELVE_DATA_API_KEY,
  ...(process.env.TWELVE_DATA_API_KEYS || "").split(",")
].map(value => String(value || "").trim()).filter(Boolean);
const apiKey = keys[0];
if (!apiKey) {
  console.error("Missing TWELVE_DATA_API_KEY (or TWELVE_DATA_API_KEYS). No Twelve Data connection was attempted.");
  process.exit(2);
}
if (typeof WebSocket !== "function") {
  console.error("This test requires Node.js 20+ with the built-in WebSocket client.");
  process.exit(2);
}

const timeoutMs = Number(process.env.TWELVE_DATA_TEST_TIMEOUT_MS || 180000);
const ws = new WebSocket(`wss://ws.twelvedata.com/v1/quotes/price?apikey=${encodeURIComponent(apiKey)}`);
let targetMinuteStart = Math.ceil(Date.now() / 60000) * 60000;
let activeMinuteStart = null;
let ticks = [];
let finished = false;
let heartbeat = null;
let timeout = null;

function finish(code, result) {
  if (finished) return;
  finished = true;
  if (heartbeat) clearInterval(heartbeat);
  if (timeout) clearTimeout(timeout);
  try { ws.close(); } catch {}
  if (result) console.log(JSON.stringify(result, null, 2));
  process.exitCode = code;
}

ws.addEventListener("open", () => {
  console.log(JSON.stringify({ event: "websocket-open", source: "TWELVE_DATA_WEBSOCKET" }));
  ws.send(JSON.stringify({ action: "subscribe", params: { symbols: "EUR/USD" } }));
  heartbeat = setInterval(() => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ action: "heartbeat" }));
  }, 10000);
  timeout = setTimeout(() => finish(1, {
    ok: false, source: "TWELVE_DATA_WEBSOCKET", symbol: "EUR/USD",
    error: "Timed out before a complete 00-25 second M1 sample was collected",
    requiredTicks: 8, collectedTicks: ticks.length
  }), timeoutMs);
});

ws.addEventListener("message", event => {
  let message;
  try { message = JSON.parse(String(event.data)); } catch { return; }
  if (message.event === "subscribe-status" || message.status === "error" || message.event === "error") {
    console.log(JSON.stringify({ event: message.event || "status", status: message.status, success: message.success, fails: message.fails, message: message.message }));
  }
  if (message.status === "error" || message.event === "error") {
    finish(1, { ok: false, source: "TWELVE_DATA_WEBSOCKET", error: message.message || message });
    return;
  }
  if (message.event !== "price" || String(message.symbol || "").toUpperCase() !== "EUR/USD") return;

  const price = Number(message.price);
  const timestamp = Number(message.timestamp) * 1000;
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(timestamp)) return;
  const minuteStart = Math.floor(timestamp / 60000) * 60000;
  const elapsedMs = timestamp - minuteStart;

  // Start only at the beginning of a new M1 candle so the test uses a full 00-25s window.
  if (activeMinuteStart === null) {
    if (minuteStart < targetMinuteStart || elapsedMs > 5000) {
      if (minuteStart >= targetMinuteStart) targetMinuteStart = minuteStart + 60000;
      return;
    }
    activeMinuteStart = minuteStart;
    ticks = [];
  }
  if (minuteStart !== activeMinuteStart) {
    if (minuteStart > activeMinuteStart) {
      targetMinuteStart = minuteStart;
      activeMinuteStart = null;
      ticks = [];
    }
    return;
  }

  if (elapsedMs <= 25000) ticks.push({ price, timestamp });
  if (elapsedMs < 25000) return;

  const frozen = ticks.filter(tick => tick.timestamp <= activeMinuteStart + 25000);
  const prices = frozen.map(tick => tick.price);
  const open = prices[0];
  const close = prices.at(-1);
  const high = Math.max(...prices);
  const low = Math.min(...prices);
  const precision = Math.max(1, Math.min(10, (String(close).split(".")[1] || "").length));
  const decision = evaluateCandleAt25({
    candle: { open, high, low, close },
    ticks: prices,
    precision
  });
  finish(0, {
    ok: true,
    source: "TWELVE_DATA_WEBSOCKET",
    symbol: "EUR/USD",
    timeframe: "M1",
    decisionWindow: {
      start: new Date(activeMinuteStart).toISOString(),
      cutoff: new Date(activeMinuteStart + 25000).toISOString(),
      evaluatedAt: new Date(timestamp).toISOString()
    },
    liveTickCount: prices.length,
    requiredTicks: 8,
    decision: decision.order,
    status: decision.status,
    reason: decision.reason,
    features: decision.features
  });
});

ws.addEventListener("error", () => finish(1, {
  ok: false, source: "TWELVE_DATA_WEBSOCKET",
  error: "WebSocket connection failed; verify API key and Twelve Data plan access"
}));
ws.addEventListener("close", event => {
  if (!finished) finish(1, {
    ok: false, source: "TWELVE_DATA_WEBSOCKET",
    error: "WebSocket closed before a decision was produced",
    closeCode: event.code,
    closeReason: event.reason || null,
    wasClean: event.wasClean,
    collectedTicks: ticks.length,
    subscription: "EUR/USD"
  });
});
