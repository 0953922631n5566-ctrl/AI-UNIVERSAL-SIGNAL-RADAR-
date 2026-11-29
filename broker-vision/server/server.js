import express from "express";
import { predictNextCandle, predictFromVisualCandles, getM1CycleWindow, getM1AlertPhase, analyzeIntrabarPullback } from "./next-candle-predictor.js";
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
  const candleFrame=candleFrames.at(-1)||null;
  if(!last)return {signal:"WAIT",phase:"WAITING",status:"NO_PRICE_FROM_APK1",
    reason:"ยังไม่มีราคาสดจาก APK 1",priceFeed:{status:"NO_DATA"},candleFeed:{status:candleFrame?"RECEIVED":"NO_DATA"},
    source:"APK1_PRICE_PLUS_APK2_CANDLES"};
  const priceAgeMs=Date.now()-Date.parse(last.receivedAt);
  if(!Number.isFinite(priceAgeMs)||priceAgeMs<0||priceAgeMs>10000)
    return {signal:"WAIT",phase:"WAITING",status:"STALE_PRICE",
      reason:"ราคาจาก APK 1 เก่าเกิน 10 วินาที จึงหยุดสัญญาณ",ageMs:priceAgeMs,
      priceFeed:{status:"STALE",ageMs:priceAgeMs},candleFeed:{status:candleFrame?"RECEIVED":"NO_DATA"},
      source:"APK1_PRICE_PLUS_APK2_CANDLES"};
  const price=Number(last.price);
  const readable=finite(price)&&price>0;
  if(!readable)return {signal:"WAIT",phase:"LIVE",status:"PRICE_UNREADABLE",
    reason:"APK 1 ส่งภาพล่าสุดมาแต่ยังอ่านราคาไม่ได้ · WAIT",
    priceFeed:{status:"UNREADABLE"},candleFeed:{status:candleFrames.length?"RECEIVED":"NO_DATA"},
    price:null,source:"APK1_PRICE_PLUS_APK2_CANDLES"};
  const captureMs=finite(last.deviceTime)?Number(last.deviceTime):Date.parse(last.receivedAt);
  const cycle=getM1CycleWindow(captureMs);
  const cycleSamples=frames.slice(-240).filter(frame=>
    finite(frame.price)&&Number(frame.price)>0&&finite(frame.deviceTime)&&
    Math.floor(Number(frame.deviceTime)/60000)===cycle.cycleId
  ).sort((a,b)=>Number(a.deviceTime)-Number(b.deviceTime));
  const recent=[];
  for(let i=cycleSamples.length-1;i>=0;i--){
    const current=Number(cycleSamples[i].price);
    const nextPrice=recent[0]?Number(recent[0].price):null;
    if(nextPrice!==null&&Math.abs(current-nextPrice)/Math.max(Math.abs(current),Math.abs(nextPrice))>0.05)break;
    recent.unshift(cycleSamples[i]);
  }
  const chartCandles=priceCandles.slice(-100);
  const currentCandle=chartCandles.at(-1);
  const prediction=analyzeIntrabarPullback({
    priceHistory:recent.map(frame=>Number(frame.price)),price:readable?price:null,
    precision:last.pricePrecision??5
  });
  const candleAgeMs=candleFrame?Date.now()-Date.parse(candleFrame.receivedAt):Infinity;
  const captureDeltaMs=candleFrame&&finite(candleFrame.deviceTime)
    ?Math.abs(Number(candleFrame.deviceTime)-captureMs):Infinity;
  const candleFresh=Number.isFinite(candleAgeMs)&&candleAgeMs>=0&&candleAgeMs<=5000;
  const sameM1Cycle=Boolean(candleFrame&&finite(candleFrame.deviceTime)&&Math.floor(Number(candleFrame.deviceTime)/60000)===cycle.cycleId);
  const streamsSynchronized=Number.isFinite(captureDeltaMs)&&captureDeltaMs<=2500&&sameM1Cycle;
  const candleReady=Boolean(candleFrame&&candleFresh&&streamsSynchronized);
  const visualPrediction=candleReady
    ?predictFromVisualCandles({candles:candleFrame.candles,
      region:{left:0,top:0,right:candleFrame.width,bottom:candleFrame.height},
      lookback:candleFrame.candles.length,price:readable?price:null})
    :{signal:"WAIT",status:!candleFrame?"APK2_NOT_CONNECTED":!candleFresh?"APK2_STALE":"APK_STREAMS_OUT_OF_SYNC",
      reason:!candleFrame?"รอภาพแท่งเทียนจาก APK 2":!candleFresh?"ภาพแท่งเทียนจาก APK 2 เก่าเกิน 5 วินาที":!sameM1Cycle?"ภาพ APK 1 และ APK 2 อยู่คนละรอบแท่ง M1":"เวลาภาพ APK 1 และ APK 2 ต่างกันเกิน 2.5 วินาที",
      detectedCandles:0,analyzedCandles:0,latestCandleState:"UNCONFIRMED",source:"APK2_CANDLE_ROI"};
  const alertPhase=getM1AlertPhase(cycle.secondsToNextCandle);
  const entryWindowOpen=alertPhase==="ANALYZE";
  const watchScreen=alertPhase==="WATCH";
  const priceSignal=["CALL","PUT"].includes(prediction.signal)?prediction.signal:"WAIT";
  const candleSignal=["CALL","PUT"].includes(visualPrediction.signal)?visualPrediction.signal:"WAIT";
  const signalsAgree=priceSignal!=="WAIT"&&priceSignal===candleSignal;
  const signalNow=entryWindowOpen&&readable&&candleReady&&signalsAgree?priceSignal:"WAIT";
  const nowMs=Date.now();
  let signalTriggeredNow=false;
  // Emit only inside the final five seconds. Once created, keep the order visible
  // for 30 seconds even when the next M1 candle has already started.
  if(signalNow!=="WAIT"&&(!lastScalperAlert||nowMs>=lastScalperAlert.expiresAt)){
    lastScalperAlert={signal:signalNow,cycleId:cycle.cycleId,triggeredAt:nowMs,expiresAt:nowMs+30000};
    signalTriggeredNow=true;
  }
  if(lastScalperAlert&&nowMs>=lastScalperAlert.expiresAt)lastScalperAlert=null;
  const activeScalperAlert=lastScalperAlert&&nowMs<lastScalperAlert.expiresAt?lastScalperAlert:null;
  const signal=signalNow!=="WAIT"?signalNow:(activeScalperAlert?.signal||"WAIT");
  const signalRemainingSec=activeScalperAlert?Math.max(0,Math.ceil((activeScalperAlert.expiresAt-nowMs)/1000)):0;
  const reason=signalNow!=="WAIT"
    ?`ราคา APK 1 และรูปแบบแท่งเทียน APK 2 ยืนยันทิศทางเดียวกันในช่วงท้ายแท่ง · ${signalNow}`
    :activeScalperAlert?`สัญญาณ ORDER ${activeScalperAlert.signal} กำลังแสดง คงเหลือ ${signalRemainingSec} วินาที`
    :watchScreen?`เฝ้าระวังหน้าจอ — เหลือเวลาท้ายแท่ง ${cycle.secondsToNextCandle} วินาที`
    :alertPhase==="ANALYZE"&&!candleReady?visualPrediction.reason
    :alertPhase==="ANALYZE"&&priceSignal==="WAIT"?"แรงราคาจาก APK 1 ยังไม่ยืนยันทิศทาง · WAIT"
    :alertPhase==="ANALYZE"&&candleSignal==="WAIT"?"รูปแบบแท่งเทียน APK 2 ยังไม่ยืนยันทิศทาง · WAIT"
    :alertPhase==="ANALYZE"?"สัญญาณจากราคาและแท่งเทียนขัดแย้งกัน · WAIT"
    :"รอจังหวะท้ายแท่ง M1";
  const activeSignal=signalTriggeredNow;
  return {
    signal,phase:"LIVE",cyclePhase:cycle.phase,
    alertPhase,mode:activeScalperAlert?"ORDER_SIGNAL":watchScreen?"WATCH_SCREEN":alertPhase==="ANALYZE"?"ANALYZING":"IDLE",
    entryWindowOpen,watchScreen,screenNotice:reason,remainingSecInCandle:cycle.secondsToNextCandle,
    alertColor:signal==="CALL"?"GREEN":signal==="PUT"?"RED":"OFF",
    soundAlert:activeSignal,signalVisible:signal!=="WAIT",
    signalExpiresAt:activeScalperAlert?new Date(activeScalperAlert.expiresAt).toISOString():null,
    signalTriggeredAt:activeScalperAlert?new Date(activeScalperAlert.triggeredAt).toISOString():null,
    signalCycleId:activeScalperAlert?activeScalperAlert.cycleId:null,
    signalRemainingSec,
    scalper:prediction,cycleId:cycle.cycleId,elapsedSeconds:cycle.elapsedSeconds,
    secondsToNextCandle:cycle.secondsToNextCandle,
    currentCandleOpen:finite(currentCandle?.open)?Number(currentCandle.open):null,
    status:!candleFrame?"WAITING_FOR_APK2":!candleReady?visualPrediction.status:
      signal!=="WAIT"?"DUAL_SOURCE_CONFIRMED":"DUAL_SOURCE_WAIT",
    price:readable?price:null,pricePrecision:last.pricePrecision??null,
    candleCount:visualPrediction.detectedCandles||0,priceCandleCount:chartCandles.length,
    priceSamples:recent.length,calibratedCandles:prediction.sampleCount||0,
    signalEligible:entryWindowOpen&&signal!=="WAIT",
    nextCandlePrediction:{...prediction,source:"APK1_PRICE_PLUS_APK2_CANDLE_CONFIRMATION"},
    visualCandlePrediction:visualPrediction,candleLookback:candleFrame?.candles?.length||0,
    latestCandleState:visualPrediction.latestCandleState||"UNCONFIRMED",
    ema5:null,priceCandles:chartCandles,visualCandles:candleFrame?.candles||[],
    chartSource:"APK2_CANDLE_ROI_PLUS_APK1_LIVE_PRICE",
    priceFeed:{status:"LIVE",ageMs:Math.round(priceAgeMs),deviceTime:last.deviceTime??null,
      source:"APK1_PRICE_ONLY",price},
    candleFeed:{status:!candleFrame?"NO_DATA":!candleFresh?"STALE":!streamsSynchronized?"OUT_OF_SYNC":"LIVE",
      ageMs:Number.isFinite(candleAgeMs)?Math.round(candleAgeMs):null,
      syncDeltaMs:Number.isFinite(captureDeltaMs)?Math.round(captureDeltaMs):null,sameM1Cycle,
      receivedAt:candleFrame?.receivedAt||null,deviceTime:candleFrame?.deviceTime||null,
      detectedCandles:candleFrame?.candles?.length||0,source:"APK2_CANDLE_ONLY"},
    signalConditions:{readablePrice:readable,priceSignal,candleSignal,signalsAgree,
      entryWindowOpen,watchScreen,target:"NEXT_M1_CANDLE",phase:cycle.phase,elapsedSeconds:cycle.elapsedSeconds,
      price:readable?price:null,strategy:"APK1_PRICE_AND_APK2_VISUAL_CONFIRMATION_M1_FIRST_25S",
      source:"APK1_PLUS_APK2",passed:signal!=="WAIT"},
    reason,analyzedAt:new Date().toISOString(),
    note:"ราคาใช้จาก APK 1 เท่านั้น · แท่งเทียนใช้จาก APK 2 เท่านั้น · ต้องยืนยันทิศทางตรงกันและเวลาตรงกัน · WATCH 10–6 วินาทีสุดท้าย · ORDER 5–1 วินาทีสุดท้าย · ค้างสัญญาณ 30 วินาที · ไม่มีคำสั่งซื้อขายอัตโนมัติ"
  };
}

app.get("/health", (_req,res)=>res.json({ok:true,service:"universal-broker-vision",version:"0.3.0-dual-apk",receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:candleFrames.length,tokenConfigured:Boolean(API_TOKEN),demoEnrollment:process.env.VISION_DEMO_ENROLLMENT==="true"}));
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
app.get("/api/vision/chart-image", (_req,res)=>{
  res.setHeader("Cache-Control","no-store, no-cache, max-age=0, must-revalidate");
  res.setHeader("Pragma","no-cache");
  if(!latestFrameImage?.base64) return res.status(204).end();
  res.type("image/jpeg").send(Buffer.from(latestFrameImage.base64,"base64"));
});
app.get("/api/vision/miniapp", (_req,res)=>{
  res.setHeader("Cache-Control","no-store, no-cache, max-age=0, must-revalidate");
  const last=frames.at(-1);
  const candleLast=candleFrames.at(-1)||null;
  const analysis=makeAnalysis();
  const visual=analysis.visualCandlePrediction||{};
  const receivedAtMs=last?Date.parse(last.receivedAt):NaN;
  const rawCaptureLatencyMs=last&&finite(last.deviceTime)?receivedAtMs-Number(last.deviceTime):NaN;
  const captureLatencyMs=Number.isFinite(rawCaptureLatencyMs)&&rawCaptureLatencyMs>=0&&rawCaptureLatencyMs<=10000?Math.round(rawCaptureLatencyMs):null;
  res.json({ok:true,receivedFrames:frames.length,receivedPriceFrames:frames.length,receivedCandleFrames:candleFrames.length,lastFrameAt:last?.receivedAt||null,
    captureTime:last&&finite(last.deviceTime)?new Date(Number(last.deviceTime)).toISOString():null,
    captureLatencyMs,ocrLatencyMs:last?.ocrLatencyMs??null,
    symbol:last?.symbol||"UNKNOWN",timeframe:last?.timeframe||"UNKNOWN",
    price:last?.price??null,pricePrecision:last?.pricePrecision??null,
    candleCount:analysis.candleCount||0,
    priceFeed:analysis.priceFeed||{status:"NO_DATA"},candleFeed:analysis.candleFeed||{status:"NO_DATA"},
    apk2LastFrameAt:candleLast?.receivedAt||null,
    roiCandleCount:visual.roiCandleCount??0,
    detectedCandles:visual.detectedCandles??0,
    analyzedCandles:visual.analyzedCandles??0,
    filteredCandles:visual.filteredCandles??0,
    rawDetectedCandles:visual.rawDetectedCandles??0,
    candleDetectionStatus:visual.status||"WAITING_FOR_APK_FRAME",
    candleLookback:candleLast?.candles?.length||0,visualCandles:candleLast?.candles||[],
    visualCandlePrediction:visual,latestCandleState:analysis.latestCandleState,
    priceCandles:priceCandles.slice(-100),chartSource:analysis.chartSource,
    priceDiagnostics:last?{ocrLineCount:last.ocrLineCount??null,priceCandidateCount:last.priceCandidateCount??null,
      axisPriceCount:last.axisPriceCount??null,priceReadStatus:last.priceReadStatus??"UNKNOWN"}:null,
    analysis});
});
app.get("/api/vision/public", (_req,res)=>{
  const last=frames.at(-1);
  res.json({ok:true,receivedFrames:frames.length,lastFrameAt:last?.receivedAt||null,
    symbol:last?.symbol||"UNKNOWN",timeframe:last?.timeframe||"UNKNOWN",
    price:last?.price??null,candleCount:makeAnalysis().candleCount||0,
    candleLookback:last?.candleLookback??5,visualCandles:last?.candles||[],analysis:makeAnalysis()});
});
app.post("/api/vision/candle-frame", auth, (req,res)=>{
  const b=req.body||{};
  if(b.captureSource!=="APK2_CANDLE_ONLY"||!finite(b.width)||!finite(b.height)||
    Number(b.width)<=0||Number(b.height)<=0||!Array.isArray(b.candles))
    return res.status(400).json({ok:false,error:"Expected APK2_CANDLE_ONLY, width, height and candles[]"});
  if(b.candles.length>300)return res.status(413).json({ok:false,error:"Too many candle candidates"});
  const deviceTime=finite(b.deviceTime)?Number(b.deviceTime):NaN;
  const deviceAge=Date.now()-deviceTime;
  if(!Number.isFinite(deviceAge)||deviceAge < -3000||deviceAge > 10000)
    return res.status(409).json({ok:false,error:"Stale or future APK2 capture rejected"});
  const width=Math.round(Number(b.width)),height=Math.round(Number(b.height));
  const candles=b.candles.slice(0,300).filter(c=>c&&["GREEN","RED"].includes(String(c.color).toUpperCase())&&
    ["x","xLeft","xRight","openY","closeY","highY","lowY"].every(k=>finite(c[k]))&&
    Number(c.x)>=0&&Number(c.x)<width&&Number(c.xLeft)>=0&&Number(c.xRight)<width&&
    Number(c.highY)>=0&&Number(c.lowY)<height&&Number(c.highY)<=Number(c.lowY)&&
    Number(c.openY)>=0&&Number(c.openY)<height&&Number(c.closeY)>=0&&Number(c.closeY)<height)
    .map(c=>({...c,color:String(c.color).toUpperCase()}));
  const frame={id:randomUUID(),receivedAt:new Date().toISOString(),deviceTime,
    sessionId:String(b.sessionId||"").slice(0,100),frameId:String(b.frameId||"").slice(0,100),
    captureSource:"APK2_CANDLE_ONLY",width,height,candles,
    candleRegion:{left:0,top:0,right:width,bottom:height},
    sourceRegion:b.candleRegion&&["left","top","right","bottom"].every(k=>finite(b.candleRegion[k]))
      ?{left:Number(b.candleRegion.left),top:Number(b.candleRegion.top),right:Number(b.candleRegion.right),bottom:Number(b.candleRegion.bottom)}:null};
  candleFrames.push(frame);
  if(candleFrames.length>MAX_CANDLE_FRAMES)candleFrames.splice(0,candleFrames.length-MAX_CANDLE_FRAMES);
  const analysis=makeAnalysis();
  res.status(202).json({ok:true,frameId:frame.id,receivedAt:frame.receivedAt,
    acceptedCandles:candles.length,analysis});
});
app.post("/api/vision/frame", auth, (req,res)=>{
  const b=req.body||{};
  if (!finite(b.width)||!finite(b.height)||!Array.isArray(b.ocr)||!Array.isArray(b.candles))
    return res.status(400).json({ok:false,error:"Expected width, height, ocr[], and candles[]"});
  // APK sends the OCR-derived price metadata directly; image upload is optional.
  // Reject delayed or future captures so stale screen prices cannot enter the live window.
  const deviceTime=finite(b.deviceTime)?Number(b.deviceTime):NaN;
  const deviceAge=Date.now()-deviceTime;
  if(!Number.isFinite(deviceAge)||deviceAge < -3000||deviceAge > 10000)
    return res.status(409).json({ok:false,error:"Stale or future APK capture rejected"});
  let imageBytes=null;
  if(b.imageBase64!==undefined){
    if(typeof b.imageBase64!=="string"||b.imageBase64.length<100||b.imageBase64.length>5_000_000||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.imageBase64))
      return res.status(400).json({ok:false,error:"Invalid optional imageBase64"});
    imageBytes=Buffer.from(b.imageBase64,"base64");
    if(imageBytes.length<75||imageBytes.length>3_750_000||imageBytes[0]!==0xff||imageBytes[1]!==0xd8||imageBytes.at(-2)!==0xff||imageBytes.at(-1)!==0xd9)
      return res.status(400).json({ok:false,error:"imageBase64 must contain a valid JPEG image"});
  }
  // Never treat arbitrary page text or integer labels as a broker instrument/price.
  const rawSymbol=String(b.symbol||"").toUpperCase().replace(/\s/g,"");
  const pairMatch=rawSymbol.match(/^([A-Z]{3})\/([A-Z]{3})(?:\(OTC\))?$/);
  const symbol=pairMatch?pairMatch[1]+"/"+pairMatch[2]+(rawSymbol.endsWith("(OTC)")?"(OTC)":""):"UNKNOWN";
  const rawTimeframe=String(b.timeframe||"").toUpperCase().trim();
  const timeframeMatch=rawTimeframe.match(/^([1-9]\d?)(S|M|H|D)$/);
  const timeframe=timeframeMatch?timeframeMatch[1]+timeframeMatch[2]:"UNKNOWN";
  const suppliedPrecision=finite(b.pricePrecision)?clamp(Math.round(Number(b.pricePrecision)),0,10):(String(b.price||"").split(".")[1]||"").length;
  const suppliedPrice=finite(b.price)&&Number(b.price)>0&&suppliedPrecision>=1?Number(b.price):null;
  const priceCandidates=b.ocr.map(x=>{
    const left=Number(x.left),right=Number(x.right),top=Number(x.top);
    // Match the APK's OCR acceptance window (4%-92% of screen height/width).
    // The previous narrower API window rejected valid price tags near the top/bottom of the chart.
    if(!Number.isFinite(left)||!Number.isFinite(right)||left<Number(b.width)*0.04||right<=left||
       (Number.isFinite(top)&&(top<Number(b.height)*0.08||top>Number(b.height)*0.92))) return null;
    const match=[...String(x.text||"").replace(/,/g,"").matchAll(/\b\d+(?:\.\d{1,10})\b/g)].at(-1);
    return match?Number(match[0]):null;
  }).filter(value=>Number.isFinite(value)&&value>0);
  // Use only the numeric value explicitly supplied by the APK. Never substitute
  // unrelated OCR text (for example a timer or menu number) as the market price.
  const price=suppliedPrice??null;
  const pricePrecision=price===null?null:suppliedPrecision;
  const priceReadStatus = suppliedPrice !== null ? "PRICE_OK_APK_DIRECT"
    : priceCandidates.length ? "OCR_TEXT_FOUND_BUT_APK_PRICE_MISSING"
    : "NO_APK_PRICE_OR_OCR_CANDIDATE";
  const axisPrices = Array.isArray(b.axisPrices) ? b.axisPrices.slice(0,30) : [];
  const frame={id:randomUUID(),receivedAt:new Date().toISOString(),deviceTime:b.deviceTime||null,
    ocrLatencyMs:finite(b.ocrLatencyMs)?clamp(Math.round(Number(b.ocrLatencyMs)),0,30000):null,
    width:Number(b.width),height:Number(b.height),symbol,
    timeframe,
    price,
    pricePrecision,
    ocrLineCount:b.ocr.length,
    priceCandidateCount:priceCandidates.length,
    axisPriceCount:axisPrices.length,
    priceReadStatus,
    axisPrices,
    ocr:b.ocr.slice(0,100),candles:b.candles,
    candleLookback:Number(b.candleLookback)===10?10:5,
    candleRegion:b.candleRegion&&finite(b.candleRegion.left)&&finite(b.candleRegion.top)&&finite(b.candleRegion.right)&&finite(b.candleRegion.bottom)
      ?{left:clamp(Number(b.candleRegion.left),0,Number(b.width)),top:clamp(Number(b.candleRegion.top),0,Number(b.height)),
        right:clamp(Number(b.candleRegion.right),0,Number(b.width)),bottom:clamp(Number(b.candleRegion.bottom),0,Number(b.height))}:null,
    chart:b.chart||null};
  frames.push(frame); if(frames.length>MAX_FRAMES) frames.splice(0,frames.length-MAX_FRAMES);
  updatePriceCandle(frame);
  if(imageBytes){
    latestFrameImage={mimeType:"image/jpeg",base64:b.imageBase64};
    void persistLatestFrame(frame,latestFrameImage).catch(error=>console.error("Frame persistence failed:",error.message));
  }
  const analysis=makeAnalysis();
  res.status(202).json({ok:true,frameId:frame.id,receivedAt:frame.receivedAt,imageReceived:Boolean(imageBytes),imageBytes:imageBytes?.length||0,analysis});
});
app.get("/api/vision/snapshot", auth, (_req,res)=>res.json({ok:true,analysis:makeAnalysis(),priceFrames:frames.slice(-20),candleFrames:candleFrames.slice(-10)}));
app.get("/api/vision/status", auth, (_req,res)=>res.json({ok:true,priceFrames:frames.length,candleFrames:candleFrames.length,lastPriceFrame:frames.at(-1)?.receivedAt||null,lastCandleFrame:candleFrames.at(-1)?.receivedAt||null,analysis:makeAnalysis()}));
await restoreLatestFrame();
app.listen(PORT,"0.0.0.0",()=>console.log(`Universal Broker Vision API listening on ${PORT}; persistent storage ${STORAGE_DIR ? "enabled" : "not configured"}`));