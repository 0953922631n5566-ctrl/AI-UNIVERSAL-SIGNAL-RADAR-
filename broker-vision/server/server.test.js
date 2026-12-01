import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { evaluateM1TickDirection, isWithinM1SignalWindow } from "./next-candle-predictor.js";
import { AdaptiveM1Engine } from "./adaptive-m1-engine.js";
import { evaluateCandleAt25 } from "./candle-intelligence-v2.js";
import { analyzePriceHistory } from "./price-analytics-engine.js";

test("Broker Vision V2 makes a one-shot candle decision from first-25-second data",()=>{
  const rising=Array.from({length:26},(_,i)=>Number((1.10000+i*0.00002).toFixed(5)));
  const candle={open:rising[0],high:rising.at(-1),low:rising[0],close:rising.at(-1)};
  const result=evaluateCandleAt25({candle,ticks:rising,precision:5});
  assert.equal(result.order,"CALL");
  assert.equal(result.decisionPointSecond,25);
  assert.equal(result.source,"BROKER_VISION_V2_CANDLE_INTELLIGENCE");
  assert.equal(result.features.evidence.bullishCandle,true);
  assert.equal(result.features.evidence.bullishTicks,true);
});

test("Broker Vision V2 returns WAIT for insufficient ticks and conflicting evidence",()=>{
  const short=evaluateCandleAt25({candle:{open:1.1,high:1.1001,low:1.1,close:1.1001},ticks:[1.1,1.10001],precision:5});
  assert.equal(short.order,"WAIT");
  assert.equal(short.status,"INSUFFICIENT_DATA");
  const chop=[1.1,1.1001,1.0999,1.1001,1.0999,1.1001,1.0999,1.1001,1.0999];
  const result=evaluateCandleAt25({candle:{open:1.1,high:1.1001,low:1.0999,close:1.0999},ticks:chop,precision:5});
  assert.equal(result.order,"WAIT");
});

test("M1 signal window opens at second zero and closes after 25 seconds",()=>{
  assert.equal(isWithinM1SignalWindow(0),true);
  assert.equal(isWithinM1SignalWindow(25000),true);
  assert.equal(isWithinM1SignalWindow(25001),false);
  assert.equal(isWithinM1SignalWindow(30000),false);
});

test("M1 order direction uses the APK V1 multi-indicator vote",()=>{
  const rising=Array.from({length:24},(_,i)=>({open:1.12000+i*.00010,high:1.12016+i*.00010,low:1.11998+i*.00010,close:1.12012+i*.00010}));
  const falling=Array.from({length:24},(_,i)=>({open:1.12200-i*.00010,high:1.12202-i*.00010,low:1.12184-i*.00010,close:1.12188-i*.00010}));
  assert.equal(evaluateM1TickDirection({open:1.12230,ticks:[1.12248,1.12249,1.12250],candles:rising,precision:5}).order,"CALL");
  assert.equal(evaluateM1TickDirection({open:1.11970,ticks:[1.11952,1.11951,1.11950],candles:falling,precision:5}).order,"PUT");
  assert.equal(evaluateM1TickDirection({open:1.12000,ticks:[1.12001,1.12002,1.12003],candles:rising.slice(0,2),precision:5}).order,"WAIT");
});

test("M1 direction can signal from one live candle after collecting APK ticks",()=>{
  const rising=Array.from({length:12},(_,i)=>1.10001+i*0.00001);
  const falling=Array.from({length:12},(_,i)=>1.20012-i*0.00001);
  const upCandle=[{open:1.10000,high:1.10012,low:1.10000,close:1.10012}];
  const downCandle=[{open:1.20013,high:1.20013,low:1.20001,close:1.20001}];
  const call=evaluateM1TickDirection({open:1.10000,ticks:rising,candles:upCandle,precision:5});
  const put=evaluateM1TickDirection({open:1.20013,ticks:falling,candles:downCandle,precision:5});
  assert.equal(call.order,"CALL");
  assert.equal(put.order,"PUT");
  assert.equal(call.indicatorInput,"APK_V1_LIVE_TICKS");
  assert.equal(put.indicatorInput,"APK_V1_LIVE_TICKS");
});

test("adaptive #303 scoring uses current M1 candle ticks collected in the first 25 seconds",()=>{
  const engine=new AdaptiveM1Engine();
  const bars=[
    {open:1.10055,high:1.10058,low:1.09995,close:1.10000}, // prior candle bearish: it must not veto a live CALL
    {open:1.10000,high:1.10021,low:1.10000,close:1.10021}
  ];
  const short=Array.from({length:7},(_,i)=>Number((1.10000+i*0.00003).toFixed(5)));
  const warmup=engine.evaluate({symbol:"EUR/USD",closedCandles:bars,ticks:short,price:short.at(-1),precision:5});
  assert.equal(warmup.order,"WAIT");
  assert.equal(warmup.status,"WAITING_FOR_8_CURRENT_CANDLE_TICKS");
  const ticks=Array.from({length:8},(_,i)=>Number((1.10000+i*0.00003).toFixed(5)));
  const result=engine.evaluate({symbol:"EUR/USD",closedCandles:bars,ticks,price:ticks.at(-1),precision:5});
  assert.equal(result.order,"CALL");
  assert.equal(result.requiredTicks,8);
  assert.equal(result.sampleCount,8);
  assert.equal(result.tickInput,"CURRENT_M1_CANDLE_TICKS_0_25S");
  assert.equal(result.source,"APK_V1_CURRENT_M1_STABLE_TICKS_0_25S");
  engine.registerSignal({symbol:"EUR/USD",order:result.order,price:ticks.at(-1),nowMs:1000,votes:result.votes,precision:5});
  engine.observeTick("EUR/USD",Number((ticks.at(-1)+0.00010).toFixed(5)),32001,5);
  const learned=engine.snapshot("EUR/USD");
  assert.equal(learned.samples,1);
  assert.equal(learned.wins,1);
  assert.equal(learned.accuracy,100);
});

test("adaptive engine blocks open-price chop and strong pullback/rejection",()=>{
  const engine=new AdaptiveM1Engine();
  const chop=[1.10000,1.10002,1.09999,1.10003,1.09998,1.10004,1.10005,1.10006];
  const chopResult=engine.evaluate({symbol:"CHOP",closedCandles:[{open:1.10000,high:1.10006,low:1.09998,close:1.10006}],ticks:chop,price:chop.at(-1),precision:5});
  assert.equal(chopResult.order,"WAIT");
  assert.equal(chopResult.guarded,true);
  assert.equal(chopResult.guardCode,"OPEN_PRICE_CHOP");
  const pullback=[1.10000,1.10005,1.10010,1.10015,1.10020,1.10018,1.10012,1.10009];
  const pullbackResult=engine.evaluate({symbol:"PULLBACK",closedCandles:[{open:1.10000,high:1.10020,low:1.10000,close:1.10009}],ticks:pullback,price:pullback.at(-1),precision:5});
  assert.equal(pullbackResult.order,"WAIT");
  assert.equal(pullbackResult.guarded,true);
  assert.ok(["STRONG_PULLBACK","OPPOSING_REJECTION","UNSTABLE_TICK_FLOW"].includes(pullbackResult.guardCode));
});

test("adaptive #303 can signal from one currently forming M1 candle without waiting for a candle close",()=>{
  const engine=new AdaptiveM1Engine();
  const ticks=Array.from({length:8},(_,i)=>Number((1.10000+i*0.00003).toFixed(5)));
  const currentCandle={open:ticks[0],high:ticks.at(-1),low:ticks[0],close:ticks.at(-1),closed:false};
  const result=engine.evaluate({symbol:"EUR/USD",closedCandles:[currentCandle],ticks,price:ticks.at(-1),precision:5});
  assert.equal(result.order,"CALL");
  assert.equal(result.candleCount,1);
  assert.equal(result.currentCandleIncluded,true);
  assert.equal(result.target,"CURRENT_M1_CANDLE");
  assert.equal(result.tickAnalysis.ready,true);
});

test("Broker Vision analyzes only live numeric price supplied by APK V1", async (t) => {
  const probe=net.createServer();
  await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(0,"127.0.0.1",resolve);});
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const serverPath=new URL("./server.js",import.meta.url).pathname;
  const child=spawn(process.execPath,[serverPath],{
    cwd:new URL(".",import.meta.url).pathname,
    env:{...process.env,PORT:String(port),VISION_API_TOKEN:"test-token",VISION_DEMO_ENROLLMENT:"true"},
    stdio:["ignore","pipe","pipe"]
  });
  let childOutput="";
  child.stdout.on("data",chunk=>{childOutput+=chunk.toString();});
  child.stderr.on("data",chunk=>{childOutput+=chunk.toString();});
  t.after(()=>child.kill("SIGTERM"));
  const base=`http://127.0.0.1:${port}`;
  let ready=false;
  for(let i=0;i<300;i++){
    if(child.exitCode!==null)break;
    try{const response=await fetch(base+"/health");if(response.ok){ready=true;break;}}catch{}
    await delay(100);
  }
  assert.equal(ready,true,`API should start; child output: ${childOutput}`);
  const health=await (await fetch(base+"/health")).json();
  assert.equal(health.version,"2.0.0-candle-intelligence-decision-at-25s");
  assert.equal(health.receivedCandleFrames,0);

  assert.equal((await fetch(base+"/api/vision/status")).status,401);
  const installationId="d5a4a2d2-9e8d-4c0f-8f9d-3f3d8f6a4c21";
  const enrollment=await fetch(base+"/api/vision/enroll",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId})
  });
  assert.equal(enrollment.status,201);
  const enrolled=await enrollment.json();
  assert.equal(typeof enrolled.token,"string");

  const prices=Array.from({length:26},(_,i)=>Number((1.12000+i*0.00003).toFixed(5)));
  // Simulate a handset clock one hour behind Render; it must remain the M1 time source.
  const captureTime=Math.floor((Date.now()-60*60*1000)/60000)*60000;
  let lastResponse;
  for(let i=0;i<prices.length;i++){
    const price=prices[i];
    const deviceTime=captureTime+i*1000;
    lastResponse=await fetch(base+"/api/vision/frame",{
      method:"POST",
      headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
      body:JSON.stringify({
        width:1536,height:691,symbol:"EUR/USD",timeframe:"1M",deviceTime,
        price,pricePrecision:5,ocrLatencyMs:31,
        // These legacy visual fields and JPEG bytes must be ignored by the analyzer.
        ocr:[{text:"999.99",left:1400,top:300,right:1470,bottom:320}],
        candles:[{x:12,color:"RED",openY:10,closeY:20,highY:8,lowY:22,bodyTopY:10,bodyBottomY:20,bodyHeight:10}],
        candleRegion:{left:0,top:0,right:500,bottom:300},
        imageBase64:"not-used-by-price-only-backend"
      })
    });
    assert.equal(lastResponse.status,202);
    if(i<25){
      const progress=await lastResponse.clone().json();
      assert.equal(progress.analysis.signal,"WAIT","V2 must not issue CALL/PUT before second 25");
      assert.equal(progress.analysis.signalVisible,false,"V2 order light must remain off before second 25");
    }
  }
  const accepted=await lastResponse.json();
  assert.equal(accepted.imageReceived,false);
  assert.equal(accepted.analysis.price,prices.at(-1));
  assert.equal(accepted.analysis.priceFeed.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.clockSource,"PHONE_SYSTEM_CLOCK");
  assert.equal(accepted.analysis.priceFeed.clockSource,"PHONE_SYSTEM_CLOCK");
  assert.equal(accepted.analysis.currentCandleSignal.source,"BROKER_VISION_V2_CANDLE_INTELLIGENCE");
  assert.equal(accepted.analysis.scalper.signal,"CALL");
  assert.equal(accepted.analysis.scalper.status,"V2_DECISION_READY");
  assert.equal(accepted.analysis.scalper.tickAnalysis.totalTicks,26);
  assert.equal(accepted.analysis.scalper.historicalCandles,0);
  assert.equal(accepted.analysis.scalper.currentCandleIncluded,true);
  assert.equal(accepted.analysis.scalper.target,"CURRENT_M1_CANDLE");
  assert.equal(accepted.analysis.signalVisible,true);
  assert.equal(accepted.analysis.signalTarget,"CURRENT_M1_CANDLE");
  assert.equal(accepted.analysis.currentCandleSignal.target,"CURRENT_M1_CANDLE");
  assert.ok(Date.parse(accepted.analysis.currentCandleSignal.triggeredAt)>0);
  assert.ok(((Date.parse(accepted.analysis.currentCandleSignal.triggeredAt)-captureTime)%60000)>=25000);
  assert.equal(accepted.analysis.signalTargetCandleId,Math.floor((captureTime+25000)/60000));
  assert.equal(accepted.analysis.scalper.target,"CURRENT_M1_CANDLE");
  assert.equal(accepted.analysis.signalConditions.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.marketAnalysis.source,"APK_PRICE_DERIVED_OHLC");
  assert.equal(accepted.analysis.visualCandleAnalysis,undefined);
  assert.equal(accepted.candleFrameReceived,undefined);

  const mini=await (await fetch(base+"/api/vision/miniapp")).json();
  assert.equal(mini.price,prices.at(-1));
  assert.equal(mini.chartSource,"APK_V1_PRICE_TICKS");
  assert.equal(mini.clockSource,"PHONE_SYSTEM_CLOCK");
  assert.equal(mini.receivedCandleFrames,0);
  assert.equal(mini.candleAnalysis,undefined);
  assert.equal(mini.analysis.marketAnalysis.source,"APK_PRICE_DERIVED_OHLC");
  assert.equal(mini.analysis.scalper.signal,"CALL");
  assert.equal(mini.analysis.earlyEntry.decisionSecond,25);
  assert.equal(mini.ocrLatencyMs,31);

  // Mini App live stream must publish a fresh event as soon as an APK price frame is accepted.
  const stream=await fetch(base+"/api/vision/events");
  assert.equal(stream.status,200);
  assert.ok((stream.headers.get("content-type")||"").includes("text/event-stream"));
  const reader=stream.body.getReader();
  const decoder=new TextDecoder();
  let initialText="";
  const initialDeadline=Date.now()+2500;
  while(Date.now()<initialDeadline&&!initialText.includes("event: update")){
    const part=await Promise.race([reader.read(),delay(2500).then(()=>({timeout:true}))]);
    if(part.timeout)break;
    initialText+=decoder.decode(part.value||new Uint8Array());
  }
  assert.ok(initialText.includes("event: update"),"SSE should send an initial snapshot to a newly connected Mini App");
  const streamedPrice=Number((prices.at(-1)+0.00003).toFixed(5));
  const streamTick=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
    body:JSON.stringify({deviceTime:Date.now(),price:streamedPrice,pricePrecision:5})
  });
  assert.equal(streamTick.status,202);
  let eventText="";
  const deadline=Date.now()+2500;
  while(Date.now()<deadline&&!eventText.includes(String(streamedPrice))){
    const part=await Promise.race([reader.read(),delay(2500).then(()=>({timeout:true}))]);
    if(part.timeout)break;
    eventText+=decoder.decode(part.value||new Uint8Array());
  }
  assert.ok(eventText.includes(String(streamedPrice)),"SSE should deliver the newly accepted APK price without waiting for polling");
  await reader.cancel();

  assert.equal((await fetch(base+"/api/vision/chart-image")).status,204);

  const apk2=await fetch(base+"/api/vision/candle-frame",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({captureSource:"APK2_CANDLE_ONLY",width:500,height:500,deviceTime:Date.now(),candles:[]})
  });
  assert.equal(apk2.status,410,"APK2 candle ingestion must be disabled");

  const invalid=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({width:1000,height:600,deviceTime:Date.now(),price:14,pricePrecision:0,
      ocr:[{text:"14.25",left:800,top:200,right:900,bottom:220}],candles:[]})
  });
  const invalidBody=await invalid.json();
  assert.equal(invalid.status,202);
  assert.equal(invalidBody.analysis.status,"PRICE_UNREADABLE",
    "OCR text must never be substituted for the APK's explicit numeric price field");

  const stale=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({width:1000,height:600,deviceTime:Date.now()-20000,price:1.12,pricePrecision:5})
  });
  assert.equal(stale.status,409,"stale APK V1 price captures must be rejected");
});


test("price analytics derives multi-factor indicators from backend OHLC",()=>{
  const candles=[];
  for(let i=0;i<60;i++){
    const open=1.10000+i*0.00010,close=open+0.00008;
    candles.push({open,high:close+0.00002,low:open-0.00002,close});
  }
  const result=analyzePriceHistory(candles,candles.at(-1).close);
  assert.equal(result.status,"READY");
  assert.equal(result.source,"APK_PRICE_DERIVED_OHLC");
  assert.equal(result.trend,"UP");
  assert.ok(result.indicators.ema5>result.indicators.ema20);
  assert.equal(result.buyPressure,100);
  assert.ok(result.levels.resistance>=result.levels.support);
  assert.equal(typeof result.signal,"string");
});

test("price analytics marks insufficient candle history as warmup",()=>{
  const result=analyzePriceHistory([{open:1,high:1.1,low:.9,close:1.05}],1.05);
  assert.equal(result.status,"WARMUP");
  assert.equal(result.bars,1);
});
