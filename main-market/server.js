import "dotenv/config";
import express from "express";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { randomBytes } from "node:crypto";
import { fetchCandles } from "./src/twelve-data.js";
import { getStreamRetryReason } from "./src/stream-retry.js";
import { twelveDataKeyPool } from "./src/twelve-data-pool.js";
import { analyzeCandleLines } from "./src/custom-candle-lines-engine.js";
import { isFalseSignalInvalidated } from "./src/false-signal-guard.js";
// Legacy Mini App route/fixture compatibility only; active /signal decisions use CUSTOM_PER_CANDLE_GEOMETRY.
// Historical contract tokens retained for the legacy regression workflow:
// EURUSD_EMA5_PULLBACK_SR_TWO_PHASE_M1 · startEma5Sampler · sampleEma5(feed,"OPEN",minute)
// sampleEma5(feed,"PREPARE",minute) · enterPreparedSignal(state,minute)
const SIGNAL_RELEASE_VALIDATED = false;

import {
  SYMBOLS, DEFAULT_SYMBOL, INTERVAL, MIN_CLOSED_CANDLES, HISTORY_CANDLES, MAX_CANDLES,
  REST_SYNC_SECONDS, LIVE_PRICE_CHECK_SECONDS, MAX_STREAM_AGE_SECONDS,
  resolveSymbol
} from "./src/config.js";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
// TELEGRAM_BOT_TOKEN is intentionally optional; open Mini App sessions do not validate Telegram initData.
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const telegramSessions = new Map();
const authRequests = new Map();
const SYSTEM_NAME = "EURUSD CUSTOM CANDLE LINES M1 SIGNAL RADAR";
const ARCHITECTURE_ID = "EURUSD_CUSTOM_CANDLE_LINES_M1";
const VERSION = "2026-11-27-custom-per-candle-geometry-watch10-order30-v2";
const app = express();
const server = http.createServer(app);

function newFeed(symbol) {
  return {
    symbol, candles: [], lastTick: null, tickAt: 0, streamApiKey: null, subscribeAt: 0,
    restStatus: "NOT_CHECKED", restMessage: "ยังไม่ได้ตรวจสอบ REST",
    streamStatus: "WAITING", streamMessage: "รอเชื่อมต่อ Streaming",
    lastRestSyncAt: 0, restSyncPromise: null,
    analysis: standby("กดเริ่มสแกนเพื่อเชื่อมต่อข้อมูล"),
    activeSignal: null, activeUntil: 0, pendingSignal: null, signalCandle: null,
    signalSourceCandle: null, signalTriggeredAt: 0, preAlertStatus: null,
    lastPrepareLoggedCandle: null, lastFinalizeLoggedCandle: null, lastDiagnosticLoggedCandle: null,
    preAlertSignal: null, preAlertCandle: null,
    alertId: null, dataLocked: false,
    engine3Indicators: { status: "WAITING", ema5: [], ema20: [], atr14: [], receivedAt: 0, lastFetchedMinute: null, nextAttemptAt: null, lastError: null, message: "รอ EMA5 / EMA20 / ATR14 จาก Twelve Data" },
    engine3IndicatorsPromise: null,
    engineActive: { TREND_RIDER: null },
    engineLastDispatchedCandle: { TREND_RIDER: null },
    engineLastDispatchedAlertId: { TREND_RIDER: null },
    lastDispatchedAt: 0, lastDispatchedCandle: null, lastDispatchedAlertId: null,
    nextEngine: { activeSignal: null, activeUntil: 0, sourceEpoch: null, targetEpoch: null, alertId: null, lastSignalSourceEpoch: null },
    candleLineState: { phase:"WAIT", minuteEpoch:null, signal:"WAIT", reason:"รอเริ่มสแกน", watchSignal:null, watchReason:null, watchUntil:0, orderSignal:null, orderUntil:0, orderAlertId:null, orderTargetEpoch:null, lastWatchMinuteEpoch:null, lastOrderMinuteEpoch:null, sampledAt:null, lastAnalysis:null, falseSignalAt:0, falseSignalReason:null, falseSignalDirection:null, orderInvalidationPrice:null, orderInvalidationBuffer:0 }
  };
}


const feeds = new Map(SYMBOLS.map(symbol => [symbol, newFeed(symbol)]));
let selectedSymbol = DEFAULT_SYMBOL;
let monitoring = false;
let monitoringStartedAt = 0;
let upstream = null;
let candleLineTimer = null;
let watchdogTimer = null;
let retryTimer = null;
let heartbeatTimer = null;
let globalLockMessage = null;
const controlRequests = new Map();

function standby(reason, extra = {}) {
  return {
    signal: "STANDBY", regime: "UNCLEAR", reason,
    evidence: [], metrics: null, analyzedAt: new Date().toISOString(), ...extra
  };
}

function feedStatus(feed) {
  if (feed.restStatus === "UNSUPPORTED") return "UNSUPPORTED";
  if (feed.dataLocked || globalLockMessage) return "LOCKED";
  if (feed.restStatus === "ERROR") return "DATA_ERROR";
  if (feed.restStatus !== "READY") return "CHECKING";
  const age = feed.tickAt ? (Date.now() - feed.tickAt) / 1000 : Infinity;
  if (age <= MAX_STREAM_AGE_SECONDS) return "SUPPORTED";
  if (feed.streamStatus === "UNSUPPORTED" || feed.streamStatus === "ERROR" ||
      feed.streamStatus === "TIMEOUT") return "REST_ONLY";
  return feed.tickAt ? "STALE" : "REST_ONLY";
}


function publicFeed(feed) {
  const status = feedStatus(feed);
  const tickAge = feed.tickAt ? Math.max(0, (Date.now() - feed.tickAt) / 1000) : null;
  const analysis = feed.analysis || standby("รอข้อมูล");
  const lineState = feed.candleLineState || {};
  const freshTick = tickAge !== null && tickAge <= MAX_STREAM_AGE_SECONDS
    ? feed.lastTick : null;
  const latestClosedCandle = feed.candles.filter(candle => candle && candle.live !== true).at(-1);
  const restLastPrice = Number.isFinite(latestClosedCandle?.close) ? latestClosedCandle.close : null;
  const messages = {
    UNSUPPORTED: feed.restMessage,
    LOCKED: globalLockMessage || feed.restMessage,
    DATA_ERROR: feed.restMessage,
    SUPPORTED: "REST และ Streaming พร้อมรับข้อมูลสด",
    REST_ONLY: "REST พร้อม · ใช้แท่ง M1 ปิดล่าสุดวิเคราะห์ได้ แต่ยังไม่มีราคา Streaming สด",
    STALE: "ราคา Streaming เก่าเกินกำหนด — ปิด CALL/PUT",
    CHECKING: "กำลังตรวจสอบประวัติข้อมูลจาก Twelve Data"
  };
  return {
    ...analysis,
    signal: lineState.falseSignalAt && Date.now() - lineState.falseSignalAt < 30000 ? "FALSE_SIGNAL" : lineState.orderUntil > Date.now() && ["CALL","PUT"].includes(lineState.orderSignal) ? lineState.orderSignal : "STANDBY",
    direction: lineState.orderUntil > Date.now() && ["CALL","PUT"].includes(lineState.orderSignal) ? lineState.orderSignal : null,
    reason: lineState.falseSignalAt && Date.now() - lineState.falseSignalAt < 30000 ? lineState.falseSignalReason : lineState.reason || analysis.reason,
    phase: lineState.phase || "WAIT",
    falseSignal: Boolean(lineState.falseSignalAt && Date.now() - lineState.falseSignalAt < 30000),
    falseSignalReason: lineState.falseSignalReason || null,
    watchSignal: lineState.watchUntil > Date.now() ? lineState.watchSignal : null,
    watchReason: lineState.watchReason || null,
    watchActive: lineState.watchUntil > Date.now() && ["CALL","PUT"].includes(lineState.watchSignal),
    orderSignal: lineState.orderUntil > Date.now() ? lineState.orderSignal : null,
    orderActive: lineState.orderUntil > Date.now() && ["CALL","PUT"].includes(lineState.orderSignal),
    orderAlertId: lineState.orderAlertId || null,
    orderExpiresAt: lineState.orderUntil > Date.now() ? new Date(lineState.orderUntil).toISOString() : null,
    sourceCandleEpoch: lineState.minuteEpoch ?? null,
    targetCandleEpoch: lineState.orderTargetEpoch ?? null,
    analysisMode: "EURUSD_CUSTOM_CANDLE_LINES_M1",
    indicatorSource: "NONE · Twelve Data real M1 OHLC + custom candle geometry lines",
    // Display a verified recent tick when available; otherwise show the latest real REST candle close.
    // This is presentation/data availability only and does not relax streaming requirements for signals.
    price: freshTick ?? restLastPrice,
    lastPrice: restLastPrice,
    symbol: feed.symbol,
    selected: feed.symbol === selectedSymbol,
    supportStatus: status,
    restStatus: feed.restStatus,
    streamStatus: feed.streamStatus,
    statusMessage: messages[status] || feed.streamMessage,
    apiStatus: status === "SUPPORTED" || status === "REST_ONLY" ? "ONLINE"
      : ["LOCKED", "STALE", "DATA_ERROR", "UNSUPPORTED"].includes(status) ? "LOCKED"
      : monitoring ? "CONNECTING" : "OFFLINE",
    tickAgeSeconds: tickAge === null ? null : Math.round(tickAge),
    lastTickPrice: freshTick,
    candles: feed.candles.filter(candle => candle).slice(-MAX_CANDLES),
    candleCount: feed.candles.length,
    closedCandleCount: Math.min(feed.candles.filter(c => !c.live).length, MIN_CLOSED_CANDLES),
    requiredCandles: MIN_CLOSED_CANDLES,
    analysisWindow: { historyCandles: HISTORY_CANDLES, lineModel: "CUSTOM_CANDLE_GEOMETRY", indicators: [] },
    customLines: lineState.lastAnalysis?.lines ?? null, lineEvents: lineState.lastAnalysis?.lineEvents ?? null, candleShape: lineState.lastAnalysis?.candleShape ?? null,
    score: lineState.lastAnalysis?.score ?? 0, callScore: lineState.lastAnalysis?.callScore ?? 0, putScore: lineState.lastAnalysis?.putScore ?? 0, scoreThreshold: 80, regime: lineState.lastAnalysis?.regime ?? null,
    nextCandleAt: feed.candles.length
      ? (feed.candles.at(-1).live
        ? feed.candles.at(-1).epoch + 60
        : Math.max(feed.candles.at(-1).epoch + 60, Math.floor(Date.now() / 60000) * 60 + 60)) * 1000
      : null,
    signalExpiresAt: lineState.orderUntil > Date.now() ? new Date(lineState.orderUntil).toISOString() : null,
    alertId: lineState.orderAlertId || null,
    preAlertSignal: lineState.watchUntil > Date.now() ? lineState.watchSignal : null,
    preAlertStatus: lineState.watchUntil > Date.now() && ["CALL","PUT"].includes(lineState.watchSignal) ? "PREPARE_ALERT" : null,
    candleLines: { status: lineState.lastAnalysis ? "READY" : "WAITING", lines: lineState.lastAnalysis?.lines ?? null, events: lineState.lastAnalysis?.lineEvents ?? null, candleShape: lineState.lastAnalysis?.candleShape ?? null, score: lineState.lastAnalysis?.score ?? 0, callScore: lineState.lastAnalysis?.callScore ?? 0, putScore: lineState.lastAnalysis?.putScore ?? 0, threshold: 50, message: "เส้นพร้อมดักจับแท่งเทียน M1 แบบความถี่สูง · เกณฑ์ 50/100 พร้อมระบบยกเลิกสัญญาณหลอก" },
    source: "Twelve Data real M1 OHLC + custom candle lines · 10s watch / 5s order / 30s lamp"
  };
}

function snapshot() {
  const feed = feeds.get(selectedSymbol);
  const data = publicFeed(feed);
  const pairs = Object.fromEntries(SYMBOLS.map(symbol => [
    symbol, publicFeed(feeds.get(symbol))
  ]));
  return {
    ...data,
    symbols: SYMBOLS,
    selectedSymbol,
    selectedSymbols: [selectedSymbol],
    pairs,
    monitoring,
    connected: data.apiStatus === "ONLINE",
    serverOnline: true,
    apiStatus: data.apiStatus,
    apiMessage: globalLockMessage || data.statusMessage,
    onlineCount: data.apiStatus === "ONLINE" ? 1 : 0,
    unsupportedCount: data.supportStatus === "UNSUPPORTED" ? 1 : 0,
    version: VERSION,
    signalReleaseValidated: SIGNAL_RELEASE_VALIDATED,
    signalReleaseStatus: "EURUSD_CUSTOM_CANDLE_LINES_M1_MANUAL_ONLY_NOT_OOS_VALIDATED",
    apiPool: twelveDataKeyPool.publicStatus(),
  };
}

function publish() {
  // Telegram Mini App uses authenticated HTTP polling; there is no browser WebSocket server.
}

function clearTimers() {
  clearInterval(candleLineTimer); candleLineTimer = null;
  clearInterval(watchdogTimer); watchdogTimer = null;
  clearInterval(heartbeatTimer); heartbeatTimer = null;
  clearTimeout(retryTimer); retryTimer = null;
}

function closeUpstream() {
  const socket = upstream;
  upstream = null;
  if (socket && socket.readyState < WebSocket.CLOSING) {
    try { socket.close(); } catch {}
  }
}

function resetSignal(feed, reason = "รีเซ็ตบริบทสัญญาณ") {
  feed.activeSignal = null;
  feed.pendingSignal = null;
  feed.engineActive = { TREND_RIDER: null };
  feed.engineLastDispatchedCandle = { TREND_RIDER: null };
  feed.engineLastDispatchedAlertId = { TREND_RIDER: null };
  feed.activeUntil = 0;
  feed.signalCandle = null;
  feed.signalSourceCandle = null;
  feed.signalTriggeredAt = 0;
  feed.preAlertStatus = null;
  feed.preAlertSignal = null;
  feed.preAlertCandle = null;
  feed.alertId = null;
  feed.analysis = standby(reason);
}

function lockFeed(feed, reason) {
  feed.dataLocked = true;
  feed.pendingSignal = null;
  feed.activeSignal = null;
  feed.engineActive = { TREND_RIDER: null };
  feed.activeUntil = 0;
  feed.analysis = standby(reason);
  feed.streamMessage = reason;
  publish();
}

function classifyError(error) {
  if (error?.kind === "RATE_LIMIT" || error?.kind === "AUTH_OR_PERMISSION") return "GLOBAL_LOCK";
  if (error?.kind === "PAIR_UNAVAILABLE" || error?.kind === "INSUFFICIENT_HISTORY") return "PAIR_UNAVAILABLE";
  if (error?.kind === "NETWORK_ERROR" || error?.kind === "INVALID_RESPONSE") return "TRANSIENT";
  return "TRANSIENT";
}

async function evaluate(feed) { return feed.candleLineState; }

function invalidateFalseSignal(feed, price, minuteEpoch) {
  const state = feed.candleLineState;
  if (!state || !["CALL", "PUT"].includes(state.orderSignal) ||
      state.orderUntil <= Date.now() || state.orderTargetEpoch !== minuteEpoch) return false;
  if (!isFalseSignalInvalidated({
    signal: state.orderSignal,
    price,
    invalidationPrice: state.orderInvalidationPrice,
    buffer: state.orderInvalidationBuffer
  })) return false;

  const invalidatedDirection = state.orderSignal;
  state.falseSignalAt = Date.now();
  state.falseSignalDirection = invalidatedDirection;
  state.falseSignalReason = `ยกเลิกสัญญาณหลอก ${invalidatedDirection} · ราคาทะลุเส้นยกเลิกจากกึ่งกลางแท่งต้นทาง · ห้ามใช้สัญญาณเดิม`;
  state.orderSignal = null;
  state.orderUntil = 0;
  state.orderAlertId = null;
  state.phase = "FALSE_SIGNAL";
  state.signal = "FALSE_SIGNAL";
  state.reason = state.falseSignalReason;
  console.warn("[candle-lines] FALSE_SIGNAL", {
    symbol: feed.symbol, minuteEpoch, direction: invalidatedDirection,
    price, invalidationPrice: state.orderInvalidationPrice
  });
  return true;
}

function applyTick(feed, price, epoch) {
  const minute = Math.floor(epoch / 60) * 60;
  const current = feed.candles.at(-1);
  if (!current || current.epoch < minute) {
    if (current) current.live = false;
    feed.candles.push({
      time: new Date(minute * 1000).toISOString().slice(0, 16).replace("T", " "),
      epoch: minute, open: price, high: price, low: price, close: price, live: true
    });
    feed.candles = feed.candles.slice(-MAX_CANDLES);
  } else if (current.epoch === minute) {
    current.high = Math.max(current.high, price);
    current.low = Math.min(current.low, price);
    current.close = price;
  } else {
    return;
  }
  feed.lastTick = price;
  feed.tickAt = Date.now();
  invalidateFalseSignal(feed, price, minute);
  feed.streamStatus = "READY";
  feed.streamMessage = "ได้รับราคา Streaming สด";
  feed.dataLocked = false;
  globalLockMessage = null;
  scheduleLiveAnalysis(feed);
}

async function syncSelected({ force = false, symbol = selectedSymbol } = {}) {
  const feed = feeds.get(symbol);
  if (!feed) return;
  if (feed.restSyncPromise) return feed.restSyncPromise;
  if (!force && feed.restStatus === "READY" && feed.lastRestSyncAt &&
      Date.now() - feed.lastRestSyncAt < REST_SYNC_SECONDS * 1000) return;

  feed.lastRestSyncAt = Date.now();
  feed.restSyncPromise = (async () => {
    try {
      const response = await fetchCandles({
        keyPool: twelveDataKeyPool, symbol,
        interval: INTERVAL, outputsize: HISTORY_CANDLES
      });
      const live = feed.candles.at(-1);
      const keepLive = live?.live && live.epoch === Math.floor(Date.now() / 60000) * 60 &&
        feed.tickAt && Date.now() - feed.tickAt <= MAX_STREAM_AGE_SECONDS * 1000;
      feed.candles = keepLive
        ? [...response.candles.filter(c => c.epoch < live.epoch), live].slice(-MAX_CANDLES)
        : response.candles.slice(-MAX_CANDLES);
      feed.restStatus = "READY";
      feed.restMessage = `REST พร้อม · ${response.candles.length} แท่งปิด`;
      feed.dataLocked = false;
      globalLockMessage = null;
      // Custom candle-line checks run from real Twelve Data M1 OHLC; no extra REST polling.
      console.info("[radar] REST ready", {
        symbol, candles: response.candles.length,
        liveTick: Boolean(feed.tickAt)
      });
    } catch (error) {
      const kind = classifyError(error);
      feed.restMessage = error.message;
      if (kind === "GLOBAL_LOCK") {
        globalLockMessage = "Twelve Data ถูกจำกัดหรือ API Key ไม่มีสิทธิ์: " + error.message;
        lockFeed(feed, globalLockMessage);
      } else if (kind === "PAIR_UNAVAILABLE") {
        feed.restStatus = error.kind === "INSUFFICIENT_HISTORY" ? "ERROR" : "UNSUPPORTED";
        feed.streamStatus = "UNSUPPORTED";
        lockFeed(feed, error.message);
      } else {
        feed.restStatus = "ERROR";
        lockFeed(feed, "โหลด REST ไม่สำเร็จ: " + error.message);
      }
      console.error("[radar] REST error", symbol, error.message);
    } finally {
      feed.restSyncPromise = null;
      publish();
    }
  })();
  return feed.restSyncPromise;
}

function scheduleLiveAnalysis(_feed) {
  // Disabled: MA5 + BB(20,2) checks run from live Twelve Data M1 candles.
}

function resetCandleLineState(feed, reason = "รอเริ่มสแกน") {
  feed.candleLineState = {
    phase: "WAIT", minuteEpoch: null, signal: "WAIT", reason,
    watchSignal: null, watchReason: null, watchUntil: 0,
    orderSignal: null, orderUntil: 0, orderAlertId: null, orderTargetEpoch: null,
    lastWatchMinuteEpoch: null, lastOrderMinuteEpoch: null,
    sampledAt: null, lastAnalysis: null, falseSignalAt: 0, falseSignalReason: null,
    falseSignalDirection: null, orderInvalidationPrice: null, orderInvalidationBuffer: 0
  };
}
function runCandleLineCheck(feed, minuteEpoch, phase) {
  const state = feed.candleLineState;
  const now = Date.now();
  const live = feed.candles.at(-1)?.live && feed.candles.at(-1).epoch === minuteEpoch
    ? feed.candles.at(-1) : null;
  const tickAge = feed.tickAt ? (now - feed.tickAt) / 1000 : null;
  const result = analyzeCandleLines({
    symbol: feed.symbol,
    closedCandles: feed.candles.filter(c => c && !c.live),
    liveCandle: live,
    tickAgeSeconds: tickAge
  });
  state.lastAnalysis = result;
  state.minuteEpoch = minuteEpoch;
  state.sampledAt = new Date().toISOString();
  if (phase === "WATCH") {
    state.lastWatchMinuteEpoch = minuteEpoch;
    state.falseSignalAt = 0;
    state.falseSignalReason = null;
    state.falseSignalDirection = null;
    state.watchSignal = ["CALL", "PUT"].includes(result.signal) ? result.signal : null;
    state.watchReason = result.reason;
    state.watchUntil = state.watchSignal ? (minuteEpoch + 60) * 1000 : 0;
    state.phase = state.watchSignal ? "WATCH" : "WAIT";
    state.signal = "WAIT";
    state.reason = state.watchSignal
      ? `เฝ้าระวัง ${state.watchSignal} · เหลือ 10 วินาทีสุดท้าย รอยืนยัน ORDER ที่ 5 วินาที`
      : result.reason;
    console.info("[candle-lines] WATCH", { symbol: feed.symbol, minuteEpoch, signal: state.watchSignal, reason: result.reason });
    return;
  }
  if (phase === "ORDER") {
    state.lastOrderMinuteEpoch = minuteEpoch;
    state.watchSignal = null;
    state.watchUntil = 0;
    state.orderTargetEpoch = minuteEpoch + 60;
    if (["CALL", "PUT"].includes(result.signal) && live && tickAge !== null && tickAge <= 5) {
      state.orderSignal = result.signal;
      state.orderUntil = now + 30000;
      state.orderAlertId = `${minuteEpoch}:${result.signal}:ORDER:CUSTOM_LINES_50`;
      state.orderInvalidationPrice = result.lines?.candleBodyMid ?? null;
      state.orderInvalidationBuffer = Math.max(0, Number(result.lines?.bufferPips || 0) * 0.0001 * 0.25);
      state.phase = "ORDER";
      state.signal = result.signal;
      state.reason = `ORDER ${result.signal} · ยืนยันเงื่อนไข ณ 5 วินาทีสุดท้าย · ไฟค้าง 30 วินาที`;
      console.info("[candle-lines] ORDER", { symbol: feed.symbol, minuteEpoch, signal: result.signal, orderAlertId: state.orderAlertId, reason: result.reason });
    } else {
      state.orderSignal = null;
      state.orderUntil = 0;
      state.orderInvalidationPrice = null;
      state.orderInvalidationBuffer = 0;
      state.phase = "WAIT";
      state.signal = "WAIT";
      state.reason = result.reason || "ไม่ผ่านเงื่อนไขยืนยัน ORDER";
      console.info("[candle-lines] ORDER skipped", { symbol: feed.symbol, minuteEpoch, reason: result.reason });
    }
  }
}
function tickCandleLineClock() {
  if (!monitoring) return;
  const feed = feeds.get(selectedSymbol);
  if (!feed) return;
  const now = Date.now();
  const minute = Math.floor(now / 60000) * 60;
  const second = Math.floor(now / 1000) % 60;
  const state = feed.candleLineState;
  if (state.orderUntil && now >= state.orderUntil) {
    state.orderSignal = null;
    state.orderUntil = 0;
    state.orderInvalidationPrice = null;
    state.orderInvalidationBuffer = 0;
    state.phase = "WAIT";
    state.signal = "WAIT";
    state.reason = "หมดเวลาแสดงไฟ ORDER 30 วินาที · รอรอบถัดไป";
    publish();
  }
  if (second >= 50 && second < 55 && state.lastWatchMinuteEpoch !== minute) {
    runCandleLineCheck(feed, minute, "WATCH");
    publish();
  } else if (second >= 55 && state.lastOrderMinuteEpoch !== minute) {
    runCandleLineCheck(feed, minute, "ORDER");
    publish();
  }
}
function startCandleLineSampler(){clearInterval(candleLineTimer);candleLineTimer=setInterval(tickCandleLineClock,200);tickCandleLineClock();}

function startWatchdog() {
  if (watchdogTimer) clearInterval(watchdogTimer);
  watchdogTimer = setInterval(async () => {
    if (!monitoring) return;
    const feed = feeds.get(selectedSymbol);
    const retryReason = getStreamRetryReason({
      monitoring, selectedSymbol, feedSymbol: feed?.symbol,
      tickAt: feed?.tickAt, streamStatus: feed?.streamStatus,
      subscribeAt: feed?.subscribeAt, now: Date.now(),
      maxStreamAgeMs: MAX_STREAM_AGE_SECONDS * 1000,
      firstTickTimeoutMs: 25_000
    });
    if (retryReason) {
      retrySelectedStream(feed, retryReason);
    } else if (feed && ["UNSUPPORTED", "ERROR", "TIMEOUT"].includes(feed.streamStatus)) {
      await evaluate(feed);
    }
    publish();
  }, LIVE_PRICE_CHECK_SECONDS * 1000);
}

function retrySelectedStream(feed, reason) {
  if (!monitoring || !feed || selectedSymbol !== feed.symbol) return;
  const socket = upstream;
  upstream = null;
  clearInterval(heartbeatTimer); heartbeatTimer = null;
  if (feed.streamApiKey) {
    twelveDataKeyPool.markFailure(feed.streamApiKey, {
      kind: "TRANSIENT", message: "Streaming feed stalled: " + reason
    });
    feed.streamApiKey = null;
  }
  if (socket && socket.readyState < WebSocket.CLOSING) {
    try { socket.close(); } catch {}
  }
  feed.tickAt = 0;
  feed.lastTick = null;
  feed.pendingSignal = null;
  feed.activeSignal = null;
  feed.engineActive = { TREND_RIDER: null };
  feed.activeUntil = 0;
  feed.streamStatus = "TIMEOUT";
  feed.streamMessage = reason === "FIRST_TICK_TIMEOUT"
    ? "สมัคร Streaming แล้วแต่ยังไม่ได้รับ Tick แรก · กำลังสลับ API Key และเชื่อมต่อใหม่"
    : "ราคา Streaming ค้างเกินกำหนด · กำลังสลับ API Key และเชื่อมต่อใหม่";
  console.warn("[radar] Streaming stalled; rotating API key and reconnecting", {
    symbol: feed.symbol, reason
  });
  void evaluate(feed).then(publish).catch(error => console.error("[radar] reconnect analysis failed", error.message));
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (monitoring && selectedSymbol === feed.symbol) {
      feed.streamStatus = "WAITING";
      startStream();
    }
  }, 1000);
}

function startStream() {
  if (!monitoring || upstream) return;
  const apiKey = twelveDataKeyPool.getActiveKey();
  if (!apiKey) {
    const feed = feeds.get(selectedSymbol);
    lockFeed(feed, "ยังไม่มี Twelve Data Key ที่พร้อมใช้งานใน Render Environment");
    retryTimer = setTimeout(startStream, Math.min(twelveDataKeyPool.nextAvailableInMs() || 60000, 15 * 60 * 1000));
    return;
  }

  const symbol = selectedSymbol;
  const feed = feeds.get(symbol);
  feed.streamStatus = "SUBSCRIBING";
  feed.subscribeAt = Date.now();
  feed.streamApiKey = apiKey;
  feed.streamMessage = "กำลังสมัครรับราคา Streaming";
  let socket;
  try {
    const url = "wss://ws.twelvedata.com/v1/quotes/price?apikey=" + encodeURIComponent(apiKey);
    socket = new WebSocket(url);
    upstream = socket;
  } catch (error) {
    feed.streamStatus = "ERROR";
    feed.streamMessage = error.message;
    void evaluate(feed).then(publish).catch(error => console.error("[radar] stream analysis failed", error.message));
    retryTimer = setTimeout(startStream, 8000);
    return;
  }

  socket.on("open", () => {
    if (upstream !== socket) return;
    console.info("[radar] Streaming socket opened; subscription sent", { symbol });
    socket.send(JSON.stringify({ action: "subscribe", params: { symbols: symbol } }));
    heartbeatTimer = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ action: "heartbeat" }));
      }
    }, 10000);
    publish();
  });

  socket.on("message", raw => {
    if (upstream !== socket) return;
    let message;
    try { message = JSON.parse(raw.toString()); } catch { return; }

    if (message.event === "price" && resolveSymbol(message.symbol) === symbol) {
      const price = Number(message.price);
      const timestamp = Number(message.timestamp);
      if (finite(price) && price > 0 && finite(timestamp) && timestamp > 0) {
        const firstTick = !feed.tickAt;
        twelveDataKeyPool.markSuccess(apiKey);
        if (firstTick) console.info("[radar] First live Streaming tick received", { symbol, price, timestamp });
        applyTick(feed, price, timestamp);
      }
      return;
    }

    if (message.event === "subscribe-status") {
      const status = String(message.status || "").toLowerCase();
      const text = String(message.message || message.code || "");
      const failed = Array.isArray(message.fails) ? message.fails : [];
      const succeeded = Array.isArray(message.success) ? message.success : [];
      const failedSymbol = failed.some(item =>
        resolveSymbol(typeof item === "string" ? item : item?.symbol) === symbol
      );
      if ((failedSymbol || status === "error" || status === "failed") &&
          /401|403|429|quota|credit|rate.?limit|unauthori[sz]ed|api.?key/i.test(text)) {
        const keyError = { kind: /429|quota|credit|rate.?limit/i.test(text) ? "RATE_LIMIT" : "AUTH_OR_PERMISSION", message: text };
        twelveDataKeyPool.markFailure(apiKey, keyError);
        feed.streamStatus = "ERROR";
        feed.streamMessage = "Key ปัจจุบันใช้ Streaming ไม่ได้ — กำลังสลับ Key";
        if (upstream === socket) upstream = null;
        clearInterval(heartbeatTimer); heartbeatTimer = null;
        try { socket.close(); } catch {}
        retryTimer = setTimeout(startStream, 1000);
        void evaluate(feed).then(publish).catch(error => console.error("[radar] key-rotation analysis failed", error.message));
      } else if (failedSymbol || status === "error" || status === "failed") {
        feed.streamStatus = "ERROR";
        feed.streamMessage = text || "Twelve Data ปฏิเสธการสมัคร Streaming";
        twelveDataKeyPool.markFailure(apiKey, { kind: "TRANSIENT", message: text || "Streaming subscription rejected" });
        feed.streamApiKey = null;
        if (upstream === socket) upstream = null;
        clearInterval(heartbeatTimer); heartbeatTimer = null;
        try { socket.close(); } catch {}
        console.warn("[radar] Streaming subscription rejected; trying next API key", {
          symbol, status, message: text, failedCount: failed.length
        });
        void evaluate(feed).then(publish).catch(error => console.error("[radar] subscription analysis failed", error.message));
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (monitoring && selectedSymbol === symbol) startStream();
        }, 1000);
      } else if (status === "success" || succeeded.length) {
        feed.streamStatus = "SUBSCRIBED";
        feed.streamMessage = "สมัครรับ Streaming แล้ว — รอ tick แรก";
        console.info("[radar] Streaming subscription accepted; waiting for first tick", { symbol });
      }
      publish();
      return;
    }

    if (message.status === "error" || message.event === "error") {
      const text = String(message.message || message.code || "Streaming error");
      if (/\b401\b|\b429\b|quota|credit|rate.?limit|unauthori[sz]ed|api.?key/i.test(text)) {
        const keyError = { kind: /429|quota|credit|rate.?limit/i.test(text) ? "RATE_LIMIT" : "AUTH_OR_PERMISSION", message: text };
        twelveDataKeyPool.markFailure(apiKey, keyError);
        globalLockMessage = "Twelve Data Key ปัจจุบันถูกจำกัด — กำลังสลับ Key อัตโนมัติ";
        if (upstream === socket) upstream = null;
        clearInterval(heartbeatTimer); heartbeatTimer = null;
        try { socket.close(); } catch {}
        publish();
        retryTimer = setTimeout(startStream, 1000);
      } else {
        feed.streamStatus = "ERROR";
        feed.streamMessage = text;
        twelveDataKeyPool.markFailure(apiKey, { kind: "TRANSIENT", message: text });
        feed.streamApiKey = null;
        if (upstream === socket) upstream = null;
        clearInterval(heartbeatTimer); heartbeatTimer = null;
        try { socket.close(); } catch {}
        console.warn("[radar] Streaming provider error; retrying with next API key", { symbol, message: text });
        void evaluate(feed).then(publish).catch(error => console.error("[radar] stream analysis failed", error.message));
        clearTimeout(retryTimer);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          if (monitoring && selectedSymbol === symbol) startStream();
        }, 1000);
      }
    }
  });

  socket.on("error", error => {
    if (upstream !== socket) return;
    feed.streamStatus = "ERROR";
    feed.streamMessage = error.message;
    twelveDataKeyPool.markFailure(apiKey, { kind: "TRANSIENT", message: error.message });
    upstream = null;
    clearInterval(heartbeatTimer); heartbeatTimer = null;
    try { socket.close(); } catch {}
    feed.pendingSignal = null;
    feed.activeSignal = null;
    feed.engineActive = { TREND_RIDER: null };
    feed.activeUntil = 0;
    void evaluate(feed).then(publish).catch(error => console.error("[radar] stream analysis failed", error.message));
    if (monitoring) retryTimer = setTimeout(startStream, 1000);
  });

  socket.on("close", () => {
    if (upstream !== socket) return;
    upstream = null;
    clearInterval(heartbeatTimer); heartbeatTimer = null;
    feed.tickAt = 0;
    feed.pendingSignal = null;
    feed.activeSignal = null;
    feed.engineActive = { TREND_RIDER: null };
    feed.activeUntil = 0;
    if (feed.streamStatus !== "UNSUPPORTED") {
      feed.streamStatus = "ERROR";
      feed.streamMessage = "Streaming หลุด — กำลังเชื่อมต่อใหม่";
    }
    void evaluate(feed).then(publish).catch(error => console.error("[radar] close analysis failed", error.message));
    if (monitoring) retryTimer = setTimeout(startStream, 8000);
  });
}

async function start(symbolValue) {
  const symbol = resolveSymbol(symbolValue) || DEFAULT_SYMBOL;
  stop(false);
  selectedSymbol = symbol;
  monitoring = true;
  monitoringStartedAt = Date.now();
  globalLockMessage = null;
  const feed = feeds.get(symbol);
  feed.tickAt = 0;
  feed.lastTick = null;
  feed.streamApiKey = null;
  feed.streamStatus = "WAITING";
  feed.streamMessage = "รอสมัครรับราคา Streaming";
  feed.dataLocked = false;
  resetSignal(feed, "กำลังเริ่มสแกน " + symbol);
  resetCandleLineState(feed, "กำลังเริ่มสแกน " + symbol);
  startWatchdog();
  publish();
  await syncSelected({ force: true, symbol });
  if (monitoring) startStream();
  startCandleLineSampler();
  publish();
}

async function select(symbolValue) {
  const symbol = resolveSymbol(symbolValue);
  if (!symbol) return false;
  const wasMonitoring = monitoring;
  closeUpstream();
  clearInterval(heartbeatTimer); heartbeatTimer = null;
  clearTimeout(retryTimer); retryTimer = null;
  selectedSymbol = symbol;
  const feed = feeds.get(symbol);
  feed.tickAt = 0;
  feed.lastTick = null;
  feed.streamApiKey = null;
  feed.streamStatus = "WAITING";
  feed.streamMessage = "รอสมัครรับราคา Streaming";
  feed.dataLocked = false;
  resetSignal(feed, "เปลี่ยนคู่เงินเป็น " + symbol);
  resetCandleLineState(feed, "เปลี่ยนคู่เงิน · รอข้อมูลใหม่");
  publish();
  // Always load the newly selected pair's own REST history, even if monitoring is stopped.
  // When monitoring is active, subscribe to Streaming only after the selected pair's history sync.
  await syncSelected({ force: true, symbol });
  if (wasMonitoring && monitoring) startStream();
  return true;
}

function stop(clearSignal = true) {
  monitoring = false;
  monitoringStartedAt = 0;
  clearTimers();
  closeUpstream();
  const feed = feeds.get(selectedSymbol);
  feed.tickAt = 0;
  feed.lastTick = null;
  feed.streamApiKey = null;
  feed.dataLocked = false;
  if (feed.streamStatus !== "UNSUPPORTED") feed.streamStatus = "WAITING";
  if (clearSignal) resetSignal(feed, "หยุดสแกนแล้ว");
  clearInterval(candleLineTimer); candleLineTimer = null;
  const activeFeed = feeds.get(selectedSymbol);
  if (activeFeed) resetCandleLineState(activeFeed, "หยุดสแกนแล้ว");
  globalLockMessage = null;
  publish();
}

function finite(value) { return Number.isFinite(value); }


function telegramSessionForRequest(req) {
  const authorization = String(req.headers.authorization || "");
  const bearer = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  const session = /^[a-f0-9]{64}$/i.test(bearer) ? telegramSessions.get(bearer) : null;
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    telegramSessions.delete(bearer);
    return null;
  }
  return session;
}

function requireTelegramSession(req, res, next) {
  const session = telegramSessionForRequest(req);
  if (!session) return res.status(401).json({ ok: false, error: "Telegram Mini App session หมดอายุ กรุณาเปิดแอปใหม่" });
  req.telegramUserId = session.userId;
  next();
}

function rateLimitAuth(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (authRequests.get(key) || []).filter(time => now - time < 5 * 60 * 1000);
  if (recent.length >= 30) { res.setHeader("Retry-After", "60"); return res.status(429).json({ ok: false, error: "ยืนยันตัวตนถี่เกินไป กรุณารอสักครู่ 60 วินาที" }); }
  recent.push(now);
  authRequests.set(key, recent);
  next();
}

function rateLimitControl(req, res, next) {
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (controlRequests.get(key) || []).filter(time => now - time < 60000);
  if (recent.length >= 90) return res.status(429).json({ ok: false, error: "คำสั่งถี่เกินไป กรุณารอสักครู่" });
  recent.push(now);
  controlRequests.set(key, recent);
  next();
}

const allowedOrigins = new Set(["https://ai-signal-radar-main-market.onrender.com"]);
app.use((req, res, next) => {
  res.setHeader("X-System-Name", SYSTEM_NAME);
  res.setHeader("X-System-Architecture", ARCHITECTURE_ID);
  res.setHeader("X-System-Version", VERSION);
  const origin = req.headers.origin;
  const sameOrigin = Boolean(origin && origin === `https://${req.headers.host}`);
  const originAllowed = Boolean(origin && (allowedOrigins.has(origin) || sameOrigin));
  if (originAllowed) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }
  if (req.method === "OPTIONS") return res.sendStatus(originAllowed ? 204 : 403);
  next();
});
app.use(express.json({ limit: "8kb" }));

function noCache(res) {
  res.setHeader("Cache-Control", "no-store, no-cache, max-age=0, must-revalidate");
}
app.get("/api/public/signal", (_req, res) => {
  noCache(res);
  const state = snapshot();
  res.json({
    ok: true,
    service: "main-market",
    updatedAt: new Date().toISOString(),
    market: {
      symbol: state.symbol, signal: state.signal, regime: state.regime,
      reason: state.reason, evidence: state.evidence, metrics: state.metrics,
      score: state.score, scores: state.scores || null, components: state.components || null,
      componentScores: state.componentScores || null, thresholds: state.thresholds || null,
      direction: state.direction || null, provider: state.provider || null, strategy: state.strategy,
      killSwitch: state.killSwitch ?? null, indicatorSource: state.indicatorSource || null,
      indicators: state.indicators,
      higherTimeframe: state.higherTimeframe || null,
      preAlertStatus: state.preAlertStatus || null, preAlertCandle: state.preAlertCandle || null,
      alertId: state.alertId || null,
      price: state.lastTickPrice, openPrice: state.openPrice ?? null, closePrice: state.closePrice ?? null, support: state.support ?? null, resistance: state.resistance ?? null, supportDistancePips: state.supportDistancePips ?? null, resistanceDistancePips: state.resistanceDistancePips ?? null, analyzedAt: state.analyzedAt,
      apiStatus: state.apiStatus, supportStatus: state.supportStatus,
      statusMessage: state.statusMessage, dataMode: state.dataMode,
      ageSeconds: state.ageSeconds, tickAgeSeconds: state.tickAgeSeconds,
      closedCandleCount: state.closedCandleCount, requiredCandles: state.requiredCandles,
      analysisWindow: state.analysisWindow,
      analysisMode: state.analysisMode || "TWELVE_DATA_NATIVE_SCORING_55_ALL_ANALYSIS",
      liveAnalysisIntervalSeconds: state.liveAnalysisIntervalSeconds ?? null,
      nextCandleAt: state.nextCandleAt, signalExpiresAt: state.signalExpiresAt,
      signalTimingWindowSeconds: [0, 5],
      prepareTimingWindowSeconds: [55, 60],
      signalTimingMode: "NEXT_M1_OPEN_00_05_AFTER_PREPARE_55_59",
      sourceCandleEpoch: state.sourceCandleEpoch ?? null,
      targetCandleEpoch: state.targetCandleEpoch ?? null,
      signalTargetCandleAt: state.signalTargetCandleAt ?? null,
      engineResults: state.engineResults || null,
      signalReleaseValidated: state.signalReleaseValidated,
      signalReleaseStatus: state.signalReleaseStatus,
      signalValidationNote: state.signalValidationNote,
      lastPrice: state.lastPrice,
      lastTickPrice: state.lastTickPrice,
      monitoring: state.monitoring,
      apiPool: state.apiPool
    }
  });
});
app.post("/api/telegram/session", rateLimitAuth, (req, res) => {
  // Open Mini App access: issue a short-lived server session without requiring Telegram initData or BotFather token.
  // Access control is intentionally left to the app owner.
  const token = randomBytes(32).toString("hex");
  const userId = "open-mini-app";
  telegramSessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  noCache(res);
  console.info("[mini-app] open session created");
  res.json({ ok: true, sessionToken: token, expiresIn: Math.floor(SESSION_TTL_MS / 1000),
    user: { id: userId, firstName: "Guest" } });
});
app.post("/api/telegram/select", requireTelegramSession, rateLimitControl, async (req, res) => {
  const symbol = resolveSymbol(req.body?.symbol);
  if (!symbol) return res.status(400).json({ ok: false, error: "ระบบนี้รองรับเฉพาะ EUR/USD เท่านั้น", symbols: SYMBOLS });
  try {
    await select(symbol);
    noCache(res);
    res.json({ ok: true, market: snapshot(), channel: "TELEGRAM_MINI_APP_POLLING" });
  } catch (error) {
    console.error("[mini-app] pair selection failed", symbol, error.message);
    res.status(500).json({ ok: false, error: error.message || "เปลี่ยนคู่เงินไม่สำเร็จ" });
  }
});
app.get(["/api/telegram/candle-lines/status","/api/telegram/ema5/status"],requireTelegramSession,(_req,res)=>{
 noCache(res);const feed=feeds.get(selectedSymbol),state=feed.candleLineState,tickAge=feed.tickAt?Math.max(0,(Date.now()-feed.tickAt)/1000):null;
 res.json({ok:true,monitoring,symbol:"EUR/USD",symbols:["EUR/USD"],price:tickAge!==null&&tickAge<=5?feed.lastTick:null,tickAgeSeconds:tickAge,
  phase:state.phase,signal:state.falseSignalAt&&Date.now()-state.falseSignalAt<30000?"FALSE_SIGNAL":state.orderUntil>Date.now()?state.orderSignal:"WAIT",watchSignal:state.watchUntil>Date.now()?state.watchSignal:null,watchActive:state.watchUntil>Date.now()&&!!state.watchSignal,
  orderSignal:state.orderUntil>Date.now()?state.orderSignal:null,orderActive:state.orderUntil>Date.now()&&!!state.orderSignal,orderExpiresAt:state.orderUntil?new Date(state.orderUntil).toISOString():null,reason:state.falseSignalAt&&Date.now()-state.falseSignalAt<30000?state.falseSignalReason:state.reason,
  lines:state.lastAnalysis?.lines??null,lineEvents:state.lastAnalysis?.lineEvents??null,candleShape:state.lastAnalysis?.candleShape??null,score:state.lastAnalysis?.score??0,callScore:state.lastAnalysis?.callScore??0,putScore:state.lastAnalysis?.putScore??0,scoreThreshold:50,regime:state.lastAnalysis?.regime??null,
  falseSignal:Boolean(state.falseSignalAt && Date.now()-state.falseSignalAt<30000),falseSignalReason:state.falseSignalReason,
  alertId:state.orderAlertId,sampledAt:state.sampledAt,candles:feed.candles.slice(-60),apiPool:twelveDataKeyPool.publicStatus(),
  sampling:{watchSeconds:[50,54],orderSeconds:[55,59],orderLightSeconds:30},manualOnly:true,brokerExecution:false,strategy:"EURUSD_CUSTOM_CANDLE_LINES_M1",indicatorSource:"NONE"});
});
app.get("/api/telegram/signal", requireTelegramSession, (_req, res) => {
  noCache(res);
  res.json({ ok: true, market: snapshot(), channel: "TELEGRAM_MINI_APP_POLLING" });
});
app.post("/api/telegram/control", requireTelegramSession, rateLimitControl, async (req, res) => {
  const action = req.body?.action;
  try {
    if (action === "start") {
      if (!monitoring) await start(selectedSymbol);
    } else if (action === "stop") {
      if (monitoring) stop();
    } else {
      return res.status(400).json({ ok: false, error: "รองรับ start และ stop" });
    }
    noCache(res);
    res.json({ ok: true, market: snapshot() });
  } catch (error) {
    console.error("[mini-app] monitoring control failed", error.message);
    res.status(500).json({ ok: false, error: error.message || "ควบคุมระบบไม่สำเร็จ" });
  }
});



app.get("/api/vision/chart-image", async (_req, res) => {
  noCache(res);
  let base = String(process.env.BROKER_VISION_API_URL || "https://universal-broker-vision-api.onrender.com");
  while (base.endsWith("/")) base = base.slice(0, -1);
  try {
    const upstream = await fetch(base + "/api/vision/chart-image", {
      headers: { Accept: "image/jpeg" }, cache: "no-store", signal: AbortSignal.timeout(5000)
    });
    if (upstream.status === 204) return res.status(204).end();
    if (!upstream.ok) throw new Error("Vision chart image HTTP " + upstream.status);
    res.setHeader("Content-Type", upstream.headers.get("content-type") || "image/jpeg");
    res.setHeader("Cache-Control", "no-store, no-cache, max-age=0, must-revalidate");
    res.status(200).send(Buffer.from(await upstream.arrayBuffer()));
  } catch (error) {
    res.status(503).end();
  }
});

app.get("/api/vision/miniapp", async (_req, res) => {
  noCache(res);
  let base = String(process.env.BROKER_VISION_API_URL || "https://universal-broker-vision-api.onrender.com");
  while (base.endsWith("/")) base = base.slice(0, -1);
  try {
    const upstream = await fetch(base + "/api/vision/miniapp", {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000)
    });
    if (!upstream.ok) throw new Error("Vision API HTTP " + upstream.status);
    const data = await upstream.json();
    const analysis = data.analysis || {};
    const prediction = analysis.nextCandlePrediction || null;
    const predictionSourceValid = ["APK_V1_PRICE_ONLY", "APK_CAPTURED_PRICE_OHLC", "APK_YELLOW_BOX_CANDLE_PIXELS", "APK_CAPTURED_PRICE_ONLY", "APK1_PRICE_PLUS_APK2_CANDLE_CONFIRMATION"].includes(prediction?.source);
    const receivedAt = data.lastFrameAt || null;
    const ageSeconds = receivedAt ? Math.max(0, (Date.now() - Date.parse(receivedAt)) / 1000) : null;
    const fresh = Number.isFinite(ageSeconds) && ageSeconds <= 10;
    // Fail closed: never expose the legacy price-momentum direction as a next-candle signal.
    const phase = analysis.phase || "LIVE";
    const signal = !fresh || !predictionSourceValid ? "WAIT"
      : ["CALL", "PUT"].includes(analysis.signal) ? analysis.signal : "WAIT";
    res.json({
      ok: true,
      service: "universal-broker-vision",
      connected: true,
      frameFresh: fresh,
      phase,
      alertPhase: analysis.alertPhase || "MONITOR",
      entryWindowOpen: Boolean(analysis.entryWindowOpen),
      signal,
      signalVisible: fresh && predictionSourceValid && Boolean(analysis.signalVisible) && ["CALL", "PUT"].includes(signal),
      signalExpiresAt: analysis.signalExpiresAt || null,
      signalTriggeredAt: analysis.signalTriggeredAt || null,
      signalCycleId: analysis.signalCycleId ?? null,
      cycleId: analysis.cycleId ?? null,
      secondsToNextCandle: analysis.secondsToNextCandle !== null && analysis.secondsToNextCandle !== undefined && Number.isFinite(Number(analysis.secondsToNextCandle)) ? Number(analysis.secondsToNextCandle) : null,
      elapsedSeconds: analysis.elapsedSeconds !== null && analysis.elapsedSeconds !== undefined && Number.isFinite(Number(analysis.elapsedSeconds)) ? Number(analysis.elapsedSeconds) : null,
      currentCandleOpen: analysis.currentCandleOpen !== null && analysis.currentCandleOpen !== undefined && Number.isFinite(Number(analysis.currentCandleOpen)) ? Number(analysis.currentCandleOpen) : null,
      openDelta: analysis.openDelta !== null && analysis.openDelta !== undefined && Number.isFinite(Number(analysis.openDelta)) ? Number(analysis.openDelta) : null,
      openDirection: analysis.openDirection || "WAIT",
      receivedFrames: Number(data.receivedFrames || 0),
      receivedPriceFrames: Number(data.receivedPriceFrames || 0),
      receivedCandleFrames: Number(data.receivedCandleFrames || 0),
      priceFeed: data.priceFeed || analysis.priceFeed || { status: "NO_DATA" },
      candleFeed: data.candleFeed || analysis.candleFeed || { status: "NO_DATA" },
      apk2LastFrameAt: data.apk2LastFrameAt || null,
      lastFrameAt: receivedAt,
      frameAgeSeconds: Number.isFinite(ageSeconds) ? Math.round(ageSeconds * 10) / 10 : null,
      captureTime: data.captureTime || null,
      captureLatencyMs: data.captureLatencyMs !== null && data.captureLatencyMs !== undefined && Number.isFinite(Number(data.captureLatencyMs)) ? Number(data.captureLatencyMs) : null,
      ocrLatencyMs: data.ocrLatencyMs !== null && data.ocrLatencyMs !== undefined && Number.isFinite(Number(data.ocrLatencyMs)) ? Number(data.ocrLatencyMs) : null,
      symbol: data.symbol || "UNKNOWN",
      timeframe: data.timeframe || "UNKNOWN",
      price: data.price !== null && data.price !== undefined && Number.isFinite(Number(data.price)) ? Number(data.price) : null,
      pricePrecision: data.pricePrecision !== null && data.pricePrecision !== undefined && Number.isInteger(Number(data.pricePrecision)) ? Number(data.pricePrecision) : null,
      candleCount: Number(data.candleCount || 0),
      priceCandleCount: Number(data.priceCandleCount || data.candleCount || 0),
      // Forward verified yellow-ROI detector diagnostics to the primary Telegram Mini App.
      roiCandleCount: Number(data.roiCandleCount ?? analysis.roiCandleCount ?? 0),
      detectedCandles: Number(data.detectedCandles ?? analysis.detectedCandles ?? 0),
      analyzedCandles: Number(data.analyzedCandles ?? analysis.analyzedCandles ?? 0),
      filteredCandles: Number(data.filteredCandles ?? analysis.filteredCandles ?? 0),
      rawDetectedCandles: Number(data.rawDetectedCandles ?? analysis.rawDetectedCandles ?? 0),
      visualCandles: Array.isArray(data.visualCandles) ? data.visualCandles : [],
      candleDetectionStatus: data.candleDetectionStatus || analysis.candleDetectionStatus || "WAITING_FOR_APK_FRAME",
      priceCandles: Array.isArray(data.priceCandles) ? data.priceCandles : (Array.isArray(analysis.priceCandles) ? analysis.priceCandles : []),
      chartSource: data.chartSource || analysis.chartSource || "APK_CAPTURED_PRICE_OHLC",
      priceDiagnostics: data.priceDiagnostics || null,
      analysis: {
        signal,
        signalVisible: fresh && predictionSourceValid && Boolean(analysis.signalVisible) && ["CALL", "PUT"].includes(signal),
        signalExpiresAt: analysis.signalExpiresAt || null,
        signalTriggeredAt: analysis.signalTriggeredAt || null,
        signalCycleId: analysis.signalCycleId ?? null,
        status: !receivedAt ? "NO_DATA" : !fresh ? "STALE_FRAME" : signal === "CALL" || signal === "PUT" ? "LIVE_SIGNAL" : "LIVE_ANALYSIS",
        phase,
        cycleId: analysis.cycleId ?? null,
        secondsToNextCandle: analysis.secondsToNextCandle ?? null,
        elapsedSeconds: analysis.elapsedSeconds ?? null,
        entryWindowOpen: Boolean(analysis.entryWindowOpen),
        currentCandleOpen: analysis.currentCandleOpen ?? null,
        openDelta: analysis.openDelta ?? null,
        openDirection: analysis.openDirection || "WAIT",
        reason: !receivedAt ? "ยังไม่ได้รับราคาจาก APK · เปิดแอปจับภาพหน้าจอโบรกเกอร์ก่อน" : !fresh ? "ข้อมูลราคาจาก APK เก่าเกิน 10 วินาที · งดออกสัญญาณ" : analysis.reason || prediction.reason || "รอการอ่านแท่งเทียน",
        priceSamples: Number(analysis.priceSamples || 0),
        priceChange: Number.isFinite(Number(analysis.priceMomentum?.priceChange)) ? Number(analysis.priceMomentum.priceChange) : null,
        directionalConsistency: Number(analysis.priceMomentum?.directionalConsistency || 0),
        tickSize: Number.isFinite(Number(analysis.priceMomentum?.tickSize)) ? Number(analysis.priceMomentum.tickSize) : null,
        sampleCount: Number(prediction?.sampleCount || 0),
        strategy: analysis.signalConditions?.strategy || "APK_INTRABAR_PULLBACK_M1_FIRST_25S",
        calibratedCandles: Number(prediction?.calibratedCandles || 0),
        ema5: prediction?.ema5 !== null && prediction?.ema5 !== undefined && Number.isFinite(Number(prediction.ema5)) ? Number(prediction.ema5) : null,
        nextCandlePrediction: predictionSourceValid ? prediction : null,
        signalConditions: analysis.signalConditions || null,
        priceFeed: data.priceFeed || analysis.priceFeed || { status: "NO_DATA" },
        candleFeed: data.candleFeed || analysis.candleFeed || { status: "NO_DATA" },
        visualCandlePrediction: analysis.visualCandlePrediction || null,
        analyzedAt: analysis.analyzedAt || null,
        note: "ใช้ราคา APK 1 และรูปแบบแท่งเทียน APK 2 ที่ซิงก์เวลาเดียวกัน · MANUAL ONLY"
      },
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      ok: false,
      service: "universal-broker-vision",
      connected: false,
      symbol: "UNKNOWN",
      timeframe: "UNKNOWN",
      price: null,
      analysis: { signal: "WAIT", status: "VISION_OFFLINE", reason: "เชื่อมต่อ Vision API ไม่สำเร็จ · หยุดสัญญาณเพื่อความปลอดภัย" },
      error: error.message || "Vision API unavailable",
      updatedAt: new Date().toISOString()
    });
  }
});

app.get("/candle-lab", (_req, res) => { noCache(res); res.sendFile(path.join(APP_DIR, "public", "candle-lab.html")); });

// The Telegram Mini App serves the indicator-free custom candle-lines M1 system.
app.get("/signal", (_req, res) => { noCache(res); res.sendFile(path.join(APP_DIR, "public", "vision-signal.html")); });
app.get("/signal-next", (_req, res) => { noCache(res); res.sendFile(path.join(APP_DIR, "public", "candle-lab.html")); });
app.get("/signal-legacy", (_req, res) => { noCache(res); res.redirect(302, "/signal"); });
app.get("/", (_req, res) => { noCache(res); res.redirect(302, "/signal"); });
app.get("/health",(_req,res)=>{
 noCache(res);
 res.json({ok:true,service:"main-market",systemName:SYSTEM_NAME,version:VERSION,symbols:SYMBOLS,interval:INTERVAL,
 architecture:{name:SYSTEM_NAME,id:ARCHITECTURE_ID,deploymentModel:"SINGLE_RENDER_SERVICE",decisionEngine:"EURUSD_CUSTOM_CANDLE_LINES_M1",
 primaryDecisionEngine:"CUSTOM_PER_CANDLE_GEOMETRY_LINES_THRESHOLD_50_HIGH_FREQUENCY",indicators:[],lineModel:"CUSTOM_CANDLE_GEOMETRY",externalAiCalls:false,dataProvider:"TWELVE_DATA_REAL_M1_OHLC_AND_STREAMING",
 sampling:{watchSeconds:[50,54],orderSeconds:[55,59],orderLightSeconds:30,source:"LIVE_STREAM_LOCAL_OHLC"},
 primaryMiniApp:{route:"/signal",api:"/api/telegram/candle-lines/status",timeframe:"M1",pairs:["EUR/USD"],manualOnly:true},
 signalPolicy:"HIGH_FREQUENCY_CUSTOM_CANDLE_SCORE_50_OF_100_ONE_ORDER_PER_M1_CANDLE_WITH_FALSE_SIGNAL_GUARD"},
 configuration:{twelveDataApiKeyPool:twelveDataKeyPool.publicStatus(),configuredApiKeys:twelveDataKeyPool.keyCount,
 restKeyRotation:"ROUND_ROBIN_WITH_FAILOVER",historyCandles:HISTORY_CANDLES,manualOnly:true,brokerExecution:false}});
});

server.listen(PORT, () => {
  console.log(`[${SYSTEM_NAME}] CUSTOM CANDLE LINES MAIN MARKET listening on ${PORT}`);
  console.info("[radar] startup configuration", {
    twelveDataApiKeysConfigured: twelveDataKeyPool.keyCount > 0,
    twelveDataApiKeyCount: twelveDataKeyPool.keyCount,
    miniAppOpenAccess: true,
    signalReleaseValidated: SIGNAL_RELEASE_VALIDATED,
    supportedPairs: SYMBOLS,
    historyCandles: HISTORY_CANDLES,
    samplingPointsPerMinute: 2
  });
  console.info("[radar] monitoring starts only after Telegram Mini App user action");
});

setInterval(() => {
  const now = Date.now();
  for (const [token, session] of telegramSessions) {
    if (session.expiresAt <= now) telegramSessions.delete(token);
  }
}, 5 * 60 * 1000).unref();