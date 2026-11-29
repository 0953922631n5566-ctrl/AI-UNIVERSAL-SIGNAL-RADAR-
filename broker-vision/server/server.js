import express from "express";
import { predictNextCandle, predictFromVisualCandles, getM1CycleWindow, getM1AlertPhase, createM1HeldSignal, getActiveM1HeldSignal, analyzeIntrabarPullback } from "./next-candle-predictor.js";
import path from "node:path";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const API_TOKEN = process.env.VISION_API_TOKEN || "";
const MAX_FRAMES = 240;
const frames = []; // APK1: live numeric price only
const candleFrames = []; // APK2: visual candle ROI only
const MAX_CANDLE_FRAMES = 120;
const priceCandles = [];
let lastPriceScale = null;
let latestFrameImage = null;
const STORAGE_DIR = process.env.VISION_STORAGE_DIR || "";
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
async function persistLatestFrame(frame, image) {
  if (!STORAGE_DIR) return;
  await mkdir(STORAGE_DIR, { recursive: true });
  await writeFile(path.join(STORAGE_DIR, "latest-frame.jpg"), Buffer.from(image.base64, "base64"));
  await writeFile(path.join(STORAGE_DIR, "latest-frame.json"), JSON.stringify({ ...frame, image: undefined }));
}
async function restoreLatestFrame() {
  if (!STORAGE_DIR) return;
  try {
    const [bytes, metadata] = await Promise.all([
      readFile(path.join(STORAGE_DIR, "latest-frame.jpg")),
      readFile(path.join(STORAGE_DIR, "latest-frame.json"), "utf8")
    ]);
    const frame = JSON.parse(metadata);
    frame.receivedAt = frame.receivedAt || new Date().toISOString();
    frames.push(frame);
    updatePriceCandle(frame);
    latestFrameImage = { mimeType: "image/jpeg", base64: bytes.toString("base64") };
    console.log("Restored latest Broker Vision frame from persistent storage");
  } catch (error) {
    if (error.code !== "ENOENT") console.error("Could not restore latest frame:", error.message);
  }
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
    last.close=price;last.samples++;
  }else{
    if(last)last.closed=true;
    priceCandles.push({epoch,open:price,high:price,low:price,close:price,samples:1,closed:false,source:"APK_CAPTURED_PRICE"});
    if(priceCandles.length>100)priceCandles.splice(0,priceCandles.length-100);
  }
}

let lastScalperAlert = null;

function makeAnalysis() {
  const last=frames.at(-1);
  if(!last)return {signal:"WAIT",phase:"WAITING",status:"NO_PRICE_FROM_APK1",
    reason:"ยังไม่มีราคาจริงจาก APK V1",priceFeed:{status:"NO_DATA",source:"APK_V1_PRICE_ONLY"},
    source:"APK_V1_PRICE_ONLY"};
  const priceAgeMs=Date.now()-Date.parse(last.receivedAt);
  if(!Number.isFinite(priceAgeMs)||priceAgeMs<0||priceAgeMs>10000)
    return {signal:"WAIT",phase:"WAITING",status:"STALE_PRICE",
      reason:"ราคาจาก APK V1 เก่าเกิน 10 วินาที จึงหยุดสัญญาณ",ageMs:priceAgeMs,
      priceFeed:{status:"STALE",ageMs:priceAgeMs,source:"APK_V1_PRICE_ONLY"},
      price:last.price,pricePrecision:last.pricePrecision,source:"APK_V1_PRICE_ONLY"};
  const price=Number(last.price);
  if(!Number.isFinite(price)||price<=0)
    return {signal:"WAIT",phase:"LIVE",status:"PRICE_UNREADABLE",
      reason:"APK V1 ยังส่งค่าราคาเป็นตัวเลขที่ใช้วิเคราะห์ไม่ได้ · WAIT",
      priceFeed:{status:"UNREADABLE",source:"APK_V1_PRICE_ONLY"},
      price:null,source:"APK_V1_PRICE_ONLY"};
  const captureMs=finite(last.deviceTime)?Number(last.deviceTime):Date.parse(last.receivedAt);
  const cycle=getM1CycleWindow(captureMs);
  const recent=frames.slice(-MAX_FRAMES).filter(frame=>
    finite(frame.price)&&Number(frame.price)>0&&finite(frame.deviceTime)&&
    Math.floor(Number(frame.deviceTime)/60000)===cycle.cycleId
  ).sort((a,b)=>Number(a.deviceTime)-Number(b.deviceTime));
  const chartCandles=priceCandles.slice(-100);
  const currentCandle=chartCandles.at(-1);
  const prediction=analyzeIntrabarPullback({
    priceHistory:recent.map(frame=>Number(frame.price)),price,
    precision:last.pricePrecision??5
  });
  const alertPhase=getM1AlertPhase(cycle.secondsToNextCandle);
  const entryWindowOpen=alertPhase==="ANALYZE";
  const watchScreen=alertPhase==="WATCH";
  const priceSignal=["CALL","PUT"].includes(prediction.signal)?prediction.signal:"WAIT";
  const signalNow=entryWindowOpen?priceSignal:"WAIT";
  const nowMs=Date.now();
  let signalTriggeredNow=false;
  if(signalNow!=="WAIT"&&(!lastScalperAlert||nowMs>=lastScalperAlert.expiresAt)){
    lastScalperAlert=createM1HeldSignal(signalNow,cycle.cycleId,nowMs,30000);
    signalTriggeredNow=true;
  }
  const activeScalperAlert=getActiveM1HeldSignal(lastScalperAlert,nowMs);
  const signal=signalNow!=="WAIT"?signalNow:(activeScalperAlert?.signal||"WAIT");
  const signalRemainingSec=activeScalperAlert?.remainingHoldSec||0;
  const reason=signalNow!=="WAIT"?`วิเคราะห์จากราคาจริง APK V1 เท่านั้น · ${signalNow} แท่งถัดไป`
    :activeScalperAlert?`สัญญาณ ORDER ${activeScalperAlert.signal} กำลังแสดง คงเหลือ ${signalRemainingSec} วินาที`
    :watchScreen?`เฝ้าระวังราคา APK V1 — เหลือเวลาท้ายแท่ง ${cycle.secondsToNextCandle} วินาที`
    :alertPhase==="ANALYZE"?prediction.reason
    :"ติดตามราคาจริงจาก APK V1 เพื่อประเมินแท่ง M1 ถัดไป";
  return {
    signal,phase:"LIVE",cyclePhase:cycle.phase,alertPhase,
    mode:activeScalperAlert?"ORDER_SIGNAL":watchScreen?"WATCH_SCREEN":entryWindowOpen?"ANALYZING":"IDLE",
    entryWindowOpen,watchScreen,screenNotice:reason,remainingSecInCandle:cycle.secondsToNextCandle,
    alertColor:signal==="CALL"?"GREEN":signal==="PUT"?"RED":"OFF",
    soundAlert:signalTriggeredNow,signalVisible:signal!=="WAIT",
    signalExpiresAt:activeScalperAlert?new Date(activeScalperAlert.expiresAt).toISOString():null,
    signalTriggeredAt:activeScalperAlert?new Date(activeScalperAlert.triggeredAt).toISOString():null,
    signalCycleId:activeScalperAlert?activeScalperAlert.cycleId:null,
    signalRemainingSec,scalper:prediction,cycleId:cycle.cycleId,
    elapsedSeconds:cycle.elapsedSeconds,secondsToNextCandle:cycle.secondsToNextCandle,
    currentCandleOpen:finite(currentCandle?.open)?Number(currentCandle.open):null,
    status:signal!=="WAIT"?"APK_V1_PRICE_SIGNAL":prediction.status,
    price,pricePrecision:last.pricePrecision??null,
    priceCandleCount:chartCandles.length,priceSamples:recent.length,
    calibratedCandles:prediction.sampleCount||0,
    signalEligible:entryWindowOpen&&signal!=="WAIT",
    nextCandlePrediction:{...prediction,source:"APK_V1_PRICE_ONLY"},
    ema5:null,priceCandles:chartCandles,chartSource:"APK_V1_PRICE_TICKS",
    priceFeed:{status:"LIVE",ageMs:Math.round(priceAgeMs),deviceTime:last.deviceTime??null,
      source:"APK_V1_PRICE_ONLY",price},
    signalConditions:{readablePrice:true,priceSignal,entryWindowOpen,watchScreen,
      target:"NEXT_M1_CANDLE",phase:cycle.phase,elapsedSeconds:cycle.elapsedSeconds,
      price,strategy:"APK_V1_LIVE_PRICE_MOMENTUM_AND_PULLBACK_M1",
      source:"APK_V1_PRICE_ONLY",passed:signal!=="WAIT"},
    reason,analyzedAt:new Date().toISOString(),
    note:"ใช้เฉพาะราคาตัวเลขที่ APK V1 อ่านจากหน้าจอโบรกเกอร์ · ไม่ใช้ภาพ/แท่งเทียนจาก APK2 · ไม่ใช้ Twelve Data หรือแหล่งราคาอื่น · ส่งสัญญาณเพื่อให้ผู้ใช้กดออเดอร์เองเท่านั้น"
  };
}

app.get("/health", (_req,res)=>res.json({ok:true,service:"universal-broker-vision",version:"0.4.0-apk-v1-price-only",receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:0,tokenConfigured:Boolean(API_TOKEN),demoEnrollment:process.env.VISION_DEMO_ENROLLMENT==="true"}));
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
app.get("/vision", (_req,res)=>res.sendFile(path.resolve("public/vision.html")));
app.get("/miniapp", (_req,res)=>res.sendFile(path.resolve("public/miniapp.html")));
app.get("/api/vision/chart-image", (_req,res)=>res.status(204).end());
app.get("/api/vision/miniapp", (_req,res)=>{
  res.setHeader("Cache-Control","no-store, no-cache, max-age=0, must-revalidate");
  const last=frames.at(-1);
  const analysis=makeAnalysis();
  const receivedAtMs=last?Date.parse(last.receivedAt):NaN;
  const rawCaptureLatencyMs=last&&finite(last.deviceTime)?receivedAtMs-Number(last.deviceTime):NaN;
  const captureLatencyMs=Number.isFinite(rawCaptureLatencyMs)&&rawCaptureLatencyMs>=0&&rawCaptureLatencyMs<=10000?Math.round(rawCaptureLatencyMs):null;
  res.json({ok:true,receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:0,
    lastFrameAt:last?.receivedAt||null,
    captureTime:last&&finite(last.deviceTime)?new Date(Number(last.deviceTime)).toISOString():null,
    captureLatencyMs,ocrLatencyMs:last?.ocrLatencyMs??null,
    symbol:last?.symbol||"UNKNOWN",timeframe:last?.timeframe||"UNKNOWN",
    price:last?.price??null,pricePrecision:last?.pricePrecision??null,
    priceFeed:analysis.priceFeed||{status:"NO_DATA",source:"APK_V1_PRICE_ONLY"},
    priceCandles:priceCandles.slice(-100),chartSource:"APK_V1_PRICE_TICKS",analysis});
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
  const deviceAge=Date.now()-deviceTime;
  if(!Number.isFinite(deviceAge)||deviceAge < -3000||deviceAge > 10000)
    return res.status(409).json({ok:false,error:"Stale or future APK V1 capture rejected"});
  const precision=finite(b.pricePrecision)?clamp(Math.round(Number(b.pricePrecision)),1,10):
    (String(b.price??"").split(".")[1]||"").length;
  const price=finite(b.price)&&Number(b.price)>0&&precision>=1?Number(b.price):null;
  const rawSymbol=String(b.symbol||"").toUpperCase().replace(/\\s/g,"");
  const pairMatch=rawSymbol.match(/^([A-Z]{3})\\/([A-Z]{3})(?:\\(OTC\\))?$/);
  const symbol=pairMatch?pairMatch[1]+"/"+pairMatch[2]+(rawSymbol.endsWith("(OTC)")?"(OTC)":""):"UNKNOWN";
  const rawTimeframe=String(b.timeframe||"").toUpperCase().trim();
  const timeframeMatch=rawTimeframe.match(/^([1-9]\\d?)(S|M|H|D)$/);
  const frame={id:randomUUID(),receivedAt:new Date().toISOString(),deviceTime,
    ocrLatencyMs:finite(b.ocrLatencyMs)?clamp(Math.round(Number(b.ocrLatencyMs)),0,30000):null,
    symbol,timeframe:timeframeMatch?timeframeMatch[1]+timeframeMatch[2]:"UNKNOWN",
    price,pricePrecision:price===null?null:precision,
    priceReadStatus:price===null?"NO_APK_V1_PRICE":"PRICE_OK_APK_V1_DIRECT",
    source:"APK_V1_PRICE_ONLY"};
  frames.push(frame);if(frames.length>MAX_FRAMES)frames.splice(0,frames.length-MAX_FRAMES);
  updatePriceCandle(frame);
  const analysis=makeAnalysis();
  res.status(202).json({ok:true,frameId:frame.id,receivedAt:frame.receivedAt,
    imageReceived:false,analysis});
});
app.get("/api/vision/snapshot", auth, (_req,res)=>res.json({ok:true,analysis:makeAnalysis(),priceFrames:frames.slice(-20),candleFrames:[]}));
app.get("/api/vision/status", auth, (_req,res)=>res.json({ok:true,priceFrames:frames.length,candleFrames:0,lastPriceFrame:frames.at(-1)?.receivedAt||null,lastCandleFrame:null,analysis:makeAnalysis()}));
await restoreLatestFrame();
app.listen(PORT,"0.0.0.0",()=>console.log(`Universal Broker Vision API listening on ${PORT}; persistent storage ${STORAGE_DIR ? "enabled" : "not configured"}`));