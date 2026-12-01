import express from "express";
import { getM1CycleWindow, getM1AlertPhase, isWithinM1SignalWindow } from "./next-candle-predictor.js";
import { evaluateCandleAt25 } from "./candle-intelligence-v2.js";
import { analyzePriceHistory } from "./price-analytics-engine.js";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_TOKEN = process.env.VISION_API_TOKEN || "";
const MAX_FRAMES = 240;
const frames = []; // APK V1 numeric live price only
let lastAcceptedDeviceTime = 0;
const miniAppClients = new Set();
const priceCandles = [];
let lastPriceScale = null;
const enrollAttempts = new Map();
const activeEnrollments = new Map();
const DEVICE_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
app.disable("x-powered-by");
app.use(express.json({ limit: "6mb" }));

function validDeviceToken(token) {
  const parts = String(token).split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const expiresAt = Number(parts[1]);
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Date.now()) return false;
  const payload = parts.slice(0, 3).join(".");
  const expected = createHmac("sha256", API_TOKEN).update(payload).digest();
  let supplied;
  try { supplied = Buffer.from(parts[3], "hex"); } catch { return false; }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}
function auth(req, res, next) {
  if (!API_TOKEN) return res.status(503).json({ ok:false, error:"VISION_API_TOKEN is not configured" });
  const token = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (token !== API_TOKEN && !validDeviceToken(token))
    return res.status(401).json({ ok:false, error:"Unauthorized or device token expired" });
  next();
}
const finite = n => n !== null && n !== undefined && n !== "" && Number.isFinite(Number(n));
const clamp = (n,a,b) => Math.max(a,Math.min(b,n));

function summarize(items) {
  const xs = items.filter(x => finite(x.price)).map(x => Number(x.price));
  if (xs.length < 2) return { direction:"WAIT", reason:"ต้องอ่านป้ายราคาได้ต่อเนื่องอย่างน้อย 2 ภาพ" };
  const first = xs[0], last = xs.at(-1), delta = last-first;
  const reportedPrecision = Number(frames.at(-1)?.pricePrecision);
  const decimals = Number.isInteger(reportedPrecision) && reportedPrecision>0
    ? reportedPrecision : (String(last).split(".")[1]?.length || 4);
  const tick = 10 ** (-Math.min(decimals,10));
  const steps = xs.slice(1).map((value,i)=>value-xs[i]);
  const up = steps.filter(value=>value>0).length;
  const down = steps.filter(value=>value<0).length;
  const dominance = steps.length ? Math.max(up,down)/steps.length : 0;
  const direction = Math.abs(delta)>=tick && dominance>=0.60
    ? (delta>0 ? "CALL" : "PUT") : "WAIT";
  return { direction, priceChange:delta, tickSize:tick, directionalConsistency:Math.round(dominance*100),
    reason:direction==="WAIT"?"ราคาเคลื่อนไหวยังไม่ถึงอย่างน้อย 1 tick หรือทิศทางยังไม่สม่ำเสมอ":`ราคาเคลื่อนไหวต่อเนื่องในทิศทาง ${direction}` };
}
function updatePriceCandle(frame) {
  if (!finite(frame?.price) || Number(frame.price) <= 0 || !finite(frame?.deviceTime)) return;
  const price=Number(frame.price);
  if(lastPriceScale!==null && Math.abs(price-lastPriceScale)/Math.max(Math.abs(price),Math.abs(lastPriceScale))>0.05){
    priceCandles.length=0;
  }
  lastPriceScale=price;
  const epoch=Math.floor(Number(frame.deviceTime)/60000)*60000;
  const last=priceCandles.at(-1);
  if(last && epoch<last.epoch) return;
  if(last && epoch===last.epoch){
    last.high=Math.max(last.high,price);last.low=Math.min(last.low,price);
    last.close=price;last.samples++;last.ticks.push(price);last.tickTimes.push(Number(frame.deviceTime));last.pricePrecision=frame.pricePrecision??last.pricePrecision??5;
  }else{
    if(last)last.closed=true;
    priceCandles.push({epoch,open:price,high:price,low:price,close:price,samples:1,ticks:[price],tickTimes:[Number(frame.deviceTime)],signalSentInThisCandle:false,decisionMade:false,closed:false,pricePrecision:frame.pricePrecision??5,source:"APK_V1_PRICE_ONLY"});
    if(priceCandles.length>100)priceCandles.splice(0,priceCandles.length-100);
  }
}

const heldSignals = new Map();
const latestEvaluations = new Map();

function processOrderTick(frame) {
  const candle=priceCandles.at(-1);
  if(!candle||!finite(frame.price)||!finite(frame.deviceTime))return;
  const symbol=frame.symbol||"UNKNOWN";
  const nowMs=Number(frame.deviceTime);
  const cycle=getM1CycleWindow(nowMs);
  const elapsedMs=cycle.elapsedMs;

  if(candle.decisionMade)return;
  if(elapsedMs<25000){
    latestEvaluations.set(symbol,{
      order:"WAIT",candidate:"WAIT",status:"V2_COLLECTING_FIRST_25_SECONDS",
      reason:"กำลังเก็บ Tick และวิเคราะห์แท่ง M1 · จะตัดสินใจที่วินาที 25",
      sampleCount:candle.ticks.length,requiredTicks:8,
      tickAnalysis:{totalTicks:candle.ticks.length,requiredTicks:8,ready:candle.ticks.length>=8},
      cycleId:cycle.cycleId,elapsedSeconds:cycle.elapsedSeconds,
      decisionPointSecond:25,decisionMade:false,
      source:"BROKER_VISION_V2_CANDLE_INTELLIGENCE"
    });
    return;
  }

  // Freeze the decision set at the 25-second cutoff. A delayed first tick after
  // the cutoff must not leak later prices into the decision.
  const cutoffMs=candle.epoch+25000;
  const tickTimes=Array.isArray(candle.tickTimes)?candle.tickTimes:[];
  const frozenTicks=candle.ticks.filter((_,index)=>Number(tickTimes[index])<=cutoffMs);
  const open=Number(candle.open);
  const high=Math.max(open,...frozenTicks);
  const low=Math.min(open,...frozenTicks);
  const close=frozenTicks.length?frozenTicks.at(-1):open;
  const frozenCandle={open,high,low,close};
  const evaluated=evaluateCandleAt25({
    candle:frozenCandle,ticks:frozenTicks,
    precision:frame.pricePrecision??candle.pricePrecision??5
  });
  candle.decisionMade=true;
  candle.decisionAt=nowMs;
  candle.decisionAtSecond=25;
  latestEvaluations.set(symbol,{
    ...evaluated,cycleId:cycle.cycleId,evaluatedAt:frame.receivedAt,
    elapsedSeconds:cycle.elapsedSeconds,decisionAt:new Date(nowMs).toISOString(),
    decisionPointSecond:25,decisionMade:true,
    tickAnalysis:{totalTicks:frozenTicks.length,requiredTicks:8,ready:frozenTicks.length>=8,
      ...(evaluated.features||{})}
  });

  if(!["CALL","PUT"].includes(evaluated.order))return;
  candle.signalSentInThisCandle=true;
  const expiresAtMs=candle.epoch+30000;
  heldSignals.set(symbol,{
    symbol,color:evaluated.order==="CALL"?"GREEN":"RED",order:evaluated.order,
    colorLabel:evaluated.order==="CALL"?"เขียว":"แดง",reason:evaluated.reason,
    analysis:evaluated,triggeredPrice:close,candleOpen:open,
    triggeredAtMs:nowMs,expiresAtMs,cycleId:cycle.cycleId,
    targetCandleId:cycle.cycleId,target:"CURRENT_M1_CANDLE",
    targetCandleOpenMs:candle.epoch
  });
}
function getHeldSignal(symbol,nowMs) {
  const current=heldSignals.get(symbol);
  if(!current)return null;
  if(nowMs>=current.expiresAtMs){heldSignals.delete(symbol);return null;}
  return {...current,remainingHoldSec:Math.max(0,Math.ceil((current.expiresAtMs-nowMs)/1000))};
}
function makeAnalysis() {
  const last=frames.at(-1);
  if(!last)return {signal:"WAIT",signalVisible:false,phase:"WAITING",status:"NO_PRICE_FROM_APK1",
    reason:"ยังไม่มีราคาจริงจาก APK V1",mode:"IDLE",watchScreen:false,
    priceFeed:{status:"NO_DATA",source:"APK_V1_PRICE_ONLY"},source:"APK_V1_PRICE_ONLY",
    marketAnalysis:{status:"INSUFFICIENT_DATA",source:"APK_PRICE_DERIVED_OHLC",signal:"WAIT"}};
  const priceAgeMs=Date.now()-Date.parse(last.receivedAt);
  if(!Number.isFinite(priceAgeMs)||priceAgeMs<0||priceAgeMs>10000)
    return {signal:"WAIT",signalVisible:false,phase:"WAITING",status:"STALE_PRICE",
      reason:"ราคาจาก APK V1 เก่าเกิน 10 วินาที จึงหยุดสัญญาณ",mode:"IDLE",watchScreen:false,
      ageMs:priceAgeMs,price:last.price,pricePrecision:last.pricePrecision,
      priceFeed:{status:"STALE",ageMs:priceAgeMs,source:"APK_V1_PRICE_ONLY"},source:"APK_V1_PRICE_ONLY",
      marketAnalysis:{status:"INSUFFICIENT_DATA",source:"APK_PRICE_DERIVED_OHLC",signal:"WAIT"}};
  const price=Number(last.price);
  if(!Number.isFinite(price)||price<=0)
    return {signal:"WAIT",signalVisible:false,phase:"LIVE",status:"PRICE_UNREADABLE",
      reason:"APK V1 ยังส่งค่าราคาเป็นตัวเลขที่ใช้วิเคราะห์ไม่ได้ · WAIT",
      mode:"IDLE",watchScreen:false,priceFeed:{status:"UNREADABLE",source:"APK_V1_PRICE_ONLY"},
      price:null,source:"APK_V1_PRICE_ONLY",marketAnalysis:{status:"INSUFFICIENT_DATA",source:"APK_PRICE_DERIVED_OHLC",signal:"WAIT"}};
  // The APK timestamp is the single source of truth for M1 boundaries and ORDER expiry.
  const nowMs=Number(last.deviceTime);
  const cycle=getM1CycleWindow(nowMs);
  const alertPhase=getM1AlertPhase(cycle.secondsToNextCandle);
  const watchScreen=alertPhase==="WATCH";
  const lastEvaluation=latestEvaluations.get(last.symbol||"UNKNOWN");
  const activeEvaluation=lastEvaluation?.cycleId===cycle.cycleId?lastEvaluation:null;
  const historyReady=Number(activeEvaluation?.sampleCount??0)>=8;
  const tickWindowReady=activeEvaluation?.tickAnalysis?.ready===true;
  const held=getHeldSignal(last.symbol||"UNKNOWN",nowMs);
  const signal=held?.order||"WAIT";
  const signalVisible=!!held;
  const reason=held
    ?`สัญญาณ ORDER: ${held.colorLabel} (${held.order}) — ค้างอีก ${held.remainingHoldSec} วินาที · ${held.reason}`
    :["WAITING_FOR_8_CURRENT_CANDLE_TICKS","WAITING_FOR_CURRENT_M1_CANDLE","ENTRY_WINDOW_CLOSED"].includes(activeEvaluation?.status)?activeEvaluation.reason
     :activeEvaluation?.guarded?`กำลังกันสัญญาณกลับตัว · ${activeEvaluation.guardReason}`
     :cycle.elapsedMs>25000?`รอแท่งถัดไป (00s) · ข้ามแท่งนี้`
     :watchScreen?`เฝ้าระวังหน้าจอ — เหลือเวลาท้ายแท่ง ${cycle.secondsToNextCandle} วินาที`
    :activeEvaluation?.order==="WAIT"?`รอความชัดเจน · ${activeEvaluation.reason}`
    :"กำลังวิเคราะห์ราคา Tick สดเพื่อหาจังหวะเข้าออเดอร์";
  const candle=priceCandles.at(-1);
  const activeCandle=candle&&candle.epoch===cycle.cycleId*60000?candle:null;
  const marketAnalysis=analyzePriceHistory(priceCandles,price);
  const prediction={signal:held?.order||"WAIT",status:held?"APK_V1_M1_MULTI_INDICATOR_ORDER_SIGNAL":activeEvaluation?.status||"WAITING_FOR_ADAPTIVE_CONFIRMATION",
    reason,source:"APK_V1_CURRENT_M1_STABLE_TICKS_0_25S",target:"CURRENT_M1_CANDLE",
    ...(held?.analysis||activeEvaluation||{}),
    open:activeCandle?.open??null,high:activeCandle?.high??null,low:activeCandle?.low??null,
    close:activeCandle?.close??null,tickCount:activeCandle?.samples??0};
  return {
    signal,phase:"LIVE",cyclePhase:cycle.phase,alertPhase,
    mode:held?"ORDER_SIGNAL":isWithinM1SignalWindow(cycle.elapsedMs)&&historyReady&&tickWindowReady?"ANALYZING":cycle.elapsedMs<=30000?"ENTRY_GRACE":"ENTRY_WINDOW_CLOSED",
    entryWindowOpen:historyReady&&tickWindowReady&&cycle.elapsedMs<=30000,watchScreen,
    tickWindow:{ready:tickWindowReady,samples:activeEvaluation?.sampleCount??0,required:8,source:"CURRENT_M1_CANDLE"},
    earlyEntry:{analysisStartSecond:0,analysisEndSecond:25,manualEntryDeadlineSecond:30,phaseLabel:held?"ORDER_READY":cycle.elapsedMs>25000?"WAIT_NEXT_CANDLE": "ANALYZING_FIRST_25S",
      elapsedSeconds:cycle.elapsedSeconds,signalWindowOpen:isWithinM1SignalWindow(cycle.elapsedMs),
      manualEntryWindowOpen:cycle.elapsedMs<=30000},
    screenNotice:reason,remainingSecInCandle:cycle.secondsToNextCandle,
    secondsToNextCandle:cycle.secondsToNextCandle,elapsedSeconds:cycle.elapsedSeconds,
    cycleId:cycle.cycleId,alertColor:held?.color||"OFF",
    guarded:!!activeEvaluation?.guarded,guardCode:activeEvaluation?.guardCode||null,
    guardReason:activeEvaluation?.guardReason||null,candidateOrder:activeEvaluation?.candidate||null,
    scoreCall:activeEvaluation?.scoreCall??null,scorePut:activeEvaluation?.scorePut??null,
    availableIndicators:activeEvaluation?.availableIndicators??null,requiredScore:activeEvaluation?.requiredScore??null,
    soundAlert:false,signalVisible,
    learning:{model:"BROKER_VISION_V2_CANDLE_INTELLIGENCE",decisionSecond:25},
    marketAnalysis,
    signalExpiresAt:held?new Date(held.expiresAtMs).toISOString():null,
    signalTriggeredAt:held?new Date(held.triggeredAtMs).toISOString():null,
    signalCycleId:held?.cycleId??null,signalTarget:held?"CURRENT_M1_CANDLE":null,signalTargetCandleId:held?.targetCandleId??null,signalTargetCandleOpenAt:held?new Date(held.targetCandleOpenMs).toISOString():null,signalRemainingSec:held?.remainingHoldSec||0,
    scalper:prediction,status:held?"APK_V1_PRICE_SIGNAL":prediction.status,
    price,pricePrecision:last.pricePrecision??null,
    priceCandleCount:priceCandles.length,priceSamples:activeCandle?.samples||0,
    calibratedCandles:priceCandles.length,signalEligible:signalVisible,
    currentCandleSignal:{...prediction,targetCandleId:held?.targetCandleId??cycle.cycleId,triggeredAt:held?new Date(held.triggeredAtMs).toISOString():null},ema5:held?.analysis?.indicators?.ema5??null,priceCandles:priceCandles.slice(-100),
    chartSource:"APK_V1_PRICE_TICKS",
    currentCandleOpen:activeCandle?.open??null,
    clockSource:"PHONE_SYSTEM_CLOCK",phoneTime:new Date(nowMs).toISOString(),
    priceFeed:{status:"LIVE",ageMs:Math.round(priceAgeMs),deviceTime:last.deviceTime??null,
      clockSource:"PHONE_SYSTEM_CLOCK",source:"APK_V1_PRICE_ONLY",price},

    signalConditions:{readablePrice:true,entryWindowOpen:historyReady&&tickWindowReady&&cycle.elapsedMs<=30000,
      watchScreen,target:"CURRENT_M1_CANDLE",phase:cycle.phase,elapsedSeconds:cycle.elapsedSeconds,
      price,strategy:"APK_V1_CURRENT_M1_STABILITY_GUARDS_FIRST_25_SECONDS",
      source:"APK_V1_PRICE_ONLY",passed:signalVisible},
    reason,analyzedAt:new Date().toISOString(),
    note:"Broker Vision V2: เก็บ Tick จากวินาที 00–24 และตัดสินใจครั้งเดียวที่วินาที 25; แสดง CALL/PUT ถึงวินาที 30 เพื่อให้ผู้ใช้เข้าออเดอร์ด้วยมือเท่านั้น"
  };
}

app.get("/health", (_req,res)=>res.json({ok:true,service:"universal-broker-vision",version:"2.0.0-candle-intelligence-decision-at-25s",receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:0,tokenConfigured:Boolean(API_TOKEN),demoEnrollment:process.env.VISION_DEMO_ENROLLMENT==="true"}));
app.post("/api/vision/enroll", (req,res)=>{
  if (process.env.VISION_DEMO_ENROLLMENT !== "true")
    return res.status(503).json({ok:false,error:"Device enrollment is disabled"});
  if (!API_TOKEN)
    return res.status(503).json({ok:false,error:"VISION_API_TOKEN is not configured"});
  const installationId=String(req.body?.installationId||"").toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(installationId))
    return res.status(400).json({ok:false,error:"A valid installationId is required"});
  const now=Date.now();
  const active=activeEnrollments.get(installationId);
  if (active && active.expiresAt>now)
    return res.status(200).json({ok:true,token:active.token,expiresAt:new Date(active.expiresAt).toISOString(),
      expiresInSeconds:Math.floor((active.expiresAt-now)/1000),reused:true});
  const attempts=(enrollAttempts.get(installationId)||[]).filter(ts=>now-ts<60*60*1000);
  if (attempts.length>=10) {
    const retryAfter=Math.max(1,Math.ceil((attempts[0]+60*60*1000-now)/1000));
    res.setHeader("Retry-After",String(retryAfter));
    return res.status(429).json({ok:false,error:"Too many enrollments for this installation; try again later",retryAfterSeconds:retryAfter});
  }
  attempts.push(now);
  enrollAttempts.set(installationId,attempts);
  const expiresAt=now+DEVICE_TOKEN_TTL_MS;
  const payload=`v1.${expiresAt}.${randomUUID()}`;
  const signature=createHmac("sha256",API_TOKEN).update(payload).digest("hex");
  const token=`${payload}.${signature}`;
  activeEnrollments.set(installationId,{token,expiresAt});
  res.status(201).json({ok:true,token,expiresAt:new Date(expiresAt).toISOString(),expiresInSeconds:DEVICE_TOKEN_TTL_MS/1000,reused:false});
});
app.get("/vision", (_req,res)=>res.redirect(302, "/miniapp"));
app.get("/miniapp", (_req,res)=>{
  // Telegram WebView can retain an older Mini App document; force a fresh UI on every open.
  res.setHeader("Cache-Control","no-store, no-cache, max-age=0, must-revalidate");
  res.setHeader("Pragma","no-cache");
  res.setHeader("Expires","0");
  res.setHeader("X-MiniApp-Version","apk-v1-phone-clock-order-30s-2026-11-30");
  res.sendFile(path.resolve("public/miniapp.html"));
});
app.get("/api/vision/chart-image", (_req,res)=>res.status(204).end());
function buildMiniAppPayload(analysis = makeAnalysis(), compact = false) {
  const last=frames.at(-1);
  const payload={ok:true,receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:0,
    lastFrameAt:last?.receivedAt||null,
    captureTime:last&&finite(last.deviceTime)?new Date(Number(last.deviceTime)).toISOString():null,
    clockSource:"PHONE_SYSTEM_CLOCK",phoneTime:last&&finite(last.deviceTime)?new Date(Number(last.deviceTime)).toISOString():null,
    ocrLatencyMs:last?.ocrLatencyMs??null,
    symbol:last?.symbol||"UNKNOWN",timeframe:last?.timeframe||"UNKNOWN",
    price:last?.price??null,pricePrecision:last?.pricePrecision??null,
    chartSource:"APK_V1_PRICE_TICKS",
    priceFeed:analysis.priceFeed||{status:"NO_DATA",source:"APK_V1_PRICE_ONLY"},
    analysis};
  // The single-screen candlestick chart needs real APK-derived OHLC on every SSE update.
  // Keep the payload bounded to the latest 100 candles for mobile WebView performance.
  payload.priceCandles=priceCandles.slice(-100);
  if (compact && payload.analysis && typeof payload.analysis === "object") {
    const {priceCandles: _omittedPriceCandles, ...smallAnalysis}=payload.analysis;
    payload.analysis=smallAnalysis;
  }
  return payload;
}
function publishMiniAppUpdate(analysis) {
  if (!miniAppClients.size) return;
  const last=frames.at(-1);
  const payload=buildMiniAppPayload(analysis, true);
  const packet=`id: ${last?.id||Date.now()}\nevent: update\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of miniAppClients) {
    try { if (!client.write(packet)) client.flush?.(); }
    catch { miniAppClients.delete(client); }
  }
}
app.get("/api/vision/miniapp", (_req,res)=>{
  res.setHeader("Cache-Control","no-store, no-cache, max-age=0, must-revalidate");
  res.json(buildMiniAppPayload());
});
app.get("/api/vision/events", (req,res)=>{
  res.status(200);
  res.setHeader("Content-Type","text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control","no-cache, no-transform");
  res.setHeader("Connection","keep-alive");
  res.setHeader("X-Accel-Buffering","no");
  res.flushHeaders?.();
  res.write("retry: 1000\n\n");
  miniAppClients.add(res);
  res.write(`event: update\ndata: ${JSON.stringify(buildMiniAppPayload(makeAnalysis(), true))}\n\n`);
  const heartbeat=setInterval(()=>{ try { res.write(": keep-alive\n\n"); } catch { clearInterval(heartbeat); miniAppClients.delete(res); } },15000);
  res.on("close",()=>{ clearInterval(heartbeat); miniAppClients.delete(res); });
});
app.get("/api/vision/public", (_req,res)=>{
  const last=frames.at(-1);
  const analysis=makeAnalysis();
  res.json({ok:true,receivedFrames:frames.length,lastFrameAt:last?.receivedAt||null,
    symbol:last?.symbol||"UNKNOWN",timeframe:last?.timeframe||"UNKNOWN",
    price:last?.price??null,pricePrecision:last?.pricePrecision??null,
    priceCandles:priceCandles.slice(-100),analysis});
});
app.post("/api/vision/candle-frame", auth, (_req,res)=>res.status(410).json({ok:false,error:"APK2 candle feed disabled; this service accepts APK V1 price only"})); 
app.post("/api/vision/frame", auth, (req,res)=>{
  const b=req.body||{};
  const deviceTime=finite(b.deviceTime)?Number(b.deviceTime):NaN;
  // Do not compare the phone clock with Render's clock: broker alignment is based on
  // the handset wall clock. Freshness is checked separately from server receive time.
  if(!Number.isFinite(deviceTime)||deviceTime<=0)
    return res.status(400).json({ok:false,error:"A valid phone deviceTime is required"});
  // Reject out-of-order captures using the phone clock itself, not Render clock skew.
  if(deviceTime<lastAcceptedDeviceTime)
    return res.status(409).json({ok:false,error:"Out-of-order phone capture rejected"});
  const precision=finite(b.pricePrecision)?clamp(Math.round(Number(b.pricePrecision)),0,10):
    (String(b.price??"").split(".")[1]||"").length;
  const price=finite(b.price)&&Number(b.price)>0&&precision>=1?Number(b.price):null;
  const rawSymbol=String(b.symbol||"").toUpperCase().replace(/\s/g,"");
  const pairMatch=rawSymbol.match(/^([A-Z]{3})\/([A-Z]{3})(?:\(OTC\))?$/);
  const symbol=pairMatch?pairMatch[1]+"/"+pairMatch[2]+(rawSymbol.endsWith("(OTC)")?"(OTC)":""):"UNKNOWN";
  const rawTimeframe=String(b.timeframe||"").toUpperCase().trim();
  const timeframeMatch=rawTimeframe.match(/^([1-9]\d?)(S|M|H|D)$/);
  const frame={id:randomUUID(),receivedAt:new Date().toISOString(),deviceTime,clockSource:"PHONE_SYSTEM_CLOCK",
    ocrLatencyMs:finite(b.ocrLatencyMs)?clamp(Math.round(Number(b.ocrLatencyMs)),0,30000):null,
    symbol,timeframe:timeframeMatch?timeframeMatch[1]+timeframeMatch[2]:"UNKNOWN",
    price,pricePrecision:price===null?null:precision,
    priceReadStatus:price===null?"NO_APK_V1_PRICE":"PRICE_OK_APK_V1_DIRECT",
    source:"APK_V1_PRICE_ONLY"};
  lastAcceptedDeviceTime=deviceTime;
  frames.push(frame);if(frames.length>MAX_FRAMES)frames.splice(0,frames.length-MAX_FRAMES);
  updatePriceCandle(frame);
  processOrderTick(frame);
  const analysis=makeAnalysis();
  publishMiniAppUpdate(analysis);
  res.status(202).json({ok:true,frameId:frame.id,receivedAt:frame.receivedAt,
    imageReceived:false,analysis});
});
app.get("/api/vision/snapshot", auth, (_req,res)=>res.json({ok:true,analysis:makeAnalysis(),priceFrames:frames.slice(-20),candleFrames:[]}));
app.get("/api/vision/status", auth, (_req,res)=>res.json({ok:true,priceFrames:frames.length,candleFrames:0,lastPriceFrame:frames.at(-1)?.receivedAt||null,lastCandleFrame:null,analysis:makeAnalysis()}));
app.listen(PORT,"0.0.0.0",()=>console.log(`Universal Broker Vision API listening on ${PORT}; APK V1 numeric price-only multi-factor analysis`));