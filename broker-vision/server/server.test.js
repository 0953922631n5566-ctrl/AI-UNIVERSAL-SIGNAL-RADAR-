import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { evaluateM1TickDirection } from "./next-candle-predictor.js";
import { AdaptiveM1Engine } from "./adaptive-m1-engine.js";
import { analyzePriceHistory } from "./price-analytics-engine.js";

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

test("adaptive engine accepts short momentum with one closed M1 candle and learns from the 30-second outcome",()=>{
  const engine=new AdaptiveM1Engine();
  const bars=[
    {open:1.10000,high:1.10055,low:1.09995,close:1.10048},
    {open:1.10048,high:1.10105,low:1.10042,close:1.10100}
  ];
  const ticks=Array.from({length:10},(_,i)=>1.10110+i*0.000015);
  const result=engine.evaluate({symbol:"EUR/USD",closedCandles:bars,ticks,price:1.10135,precision:5});
  assert.equal(result.historicalCandles,1);
  assert.equal(result.order,"CALL");
  assert.equal(result.sampleCount,ticks.length);
  assert.equal(result.tickAnalysis.totalTicks,ticks.length);
  assert.equal(result.tickAnalysis.tailAligned,true);
  assert.equal(result.guarded,false);
  assert.equal(result.tickInput,"ALL_VALID_TICKS_IN_CURRENT_M1");
  assert.equal(result.source,"APK_V1_QUICK_M1_CONFIRMATION_ONE_CLOSED_CANDLE");
  engine.registerSignal({symbol:"EUR/USD",order:result.order,price:1.10135,nowMs:1000,votes:result.votes,precision:5});
  engine.observeTick("EUR/USD",1.10145,32001,5);
  const learned=engine.snapshot("EUR/USD");
  assert.equal(learned.samples,1);
  assert.equal(learned.wins,1);
  assert.equal(learned.accuracy,100);
});


test("adaptive engine blocks choppy ticks and a late opposing reversal",()=>{
  const engine=new AdaptiveM1Engine();
  const bars=[
    {open:1.10000,high:1.10055,low:1.09995,close:1.10048},
    {open:1.10048,high:1.10105,low:1.10042,close:1.10100}
  ];
  const choppy=[1.10100,1.10105,1.10102,1.10106,1.10103,1.10107,1.10104,1.10108];
  const blocked=engine.evaluate({symbol:"EUR/USD",closedCandles:bars,ticks:choppy,price:choppy.at(-1),precision:5});
  assert.equal(blocked.order,"WAIT");
  assert.equal(blocked.guarded,true);
  assert.equal(blocked.guardCode,"MOMENTUM_NOT_SUSTAINED");

  const reversing=[1.10100,1.10104,1.10108,1.10112,1.10116,1.10120,1.10117,1.10114,1.10111,1.10108];
  const reversal=engine.evaluate({symbol:"EUR/USD",closedCandles:bars,ticks:reversing,price:reversing.at(-1),precision:5});
  assert.equal(reversal.order,"WAIT");
  assert.equal(reversal.guarded,true);
});


test("quick confirmation accepts short directional move without requiring a long candle",()=>{
  const engine=new AdaptiveM1Engine();
  const shortBar={open:1.10000,high:1.10006,low:1.09999,close:1.10005};
  const ticks=[1.10005,1.10006,1.10007,1.10008,1.10009,1.10010];
  const result=engine.evaluate({symbol:"EUR/USD",closedCandles:[shortBar],ticks,price:ticks.at(-1),precision:5});
  assert.equal(result.order,"CALL");
  assert.equal(result.historicalCandles,1);
  assert.equal(result.tickAnalysis.tailAligned,true);
  assert.equal(result.guarded,false);
});

test("quick confirmation still blocks an immediate two-tick reversal",()=>{
  const engine=new AdaptiveM1Engine();
  const shortBar={open:1.10000,high:1.10020,low:1.09995,close:1.10018};
  const ticks=[1.10010,1.10014,1.10018,1.10016,1.10014];
  const result=engine.evaluate({symbol:"EUR/USD",closedCandles:[shortBar],ticks,price:ticks.at(-1),precision:5});
  assert.equal(result.order,"WAIT");
  assert.equal(result.guarded,true);
});
\ntest("Broker Vision analyzes only live numeric price supplied by APK V1", async (t) => {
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
  assert.equal(health.version,"0.7.0-phone-clock-order-30s");
  assert.equal(health.receivedCandleFrames,0);

  assert.equal((await fetch(base+"/api/vision/status")).status,401);
  const installationId="d5a4a2d2-9e8d-4c0f-8f9d-3f3d8f6a4c21";
  const enrollment=await fetch(base+"/api/vision/enroll",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId})
  });
  assert.equal(enrollment.status,201);
  const enrolled=await enrollment.json();
  assert.equal(typeof enrolled.token,"string");

  const prices=[1.12000,1.12003,1.12006,1.12009];
  // Simulate a handset clock one hour behind Render; it must remain the M1 time source.
  const captureTime=Date.now()-60*60*1000;
  let lastResponse;
  for(const price of prices){
    const deviceTime=Date.now();
    lastResponse=await fetch(base+"/api/vision/frame",{
      method:"POST",
      headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
      body:JSON.stringify({
        width:1536,height:691,symbol:"EUR/USD",timeframe:"1M",deviceTime:captureTime,
        price,pricePrecision:5,ocrLatencyMs:31,
        // These legacy visual fields and JPEG bytes must be ignored by the analyzer.
        ocr:[{text:"999.99",left:1400,top:300,right:1470,bottom:320}],
        candles:[{x:12,color:"RED",openY:10,closeY:20,highY:8,lowY:22,bodyTopY:10,bodyBottomY:20,bodyHeight:10}],
        candleRegion:{left:0,top:0,right:500,bottom:300},
        imageBase64:"not-used-by-price-only-backend"
      })
    });
    assert.equal(lastResponse.status,202);
  }
  const accepted=await lastResponse.json();
  assert.equal(accepted.imageReceived,false);
  assert.equal(accepted.analysis.price,prices.at(-1));
  assert.equal(accepted.analysis.priceFeed.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.clockSource,"PHONE_SYSTEM_CLOCK");
  assert.equal(accepted.analysis.priceFeed.clockSource,"PHONE_SYSTEM_CLOCK");
  assert.equal(accepted.analysis.nextCandlePrediction.source,"APK_V1_PRICE_DERIVED_M1");
  assert.equal(accepted.analysis.scalper.signal,"WAIT");
  assert.ok(["WAITING_FOR_TWO_CLOSED_M1_CANDLES","WAITING_FOR_STRONG_TICK_CONFIRMATION","WAITING_FOR_QUICK_CONFIRMATION","ADAPTIVE_CONFIRMATION_WAIT"].includes(accepted.analysis.scalper.status),`unexpected WAIT status for current M1 phase: ${accepted.analysis.scalper.status}`);
  assert.equal(accepted.analysis.signalVisible,false);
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
  assert.equal(mini.analysis.scalper.signal,"WAIT");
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
