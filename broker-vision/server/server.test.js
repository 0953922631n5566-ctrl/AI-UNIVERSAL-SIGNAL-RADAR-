import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { evaluateM1TickDirection } from "./next-candle-predictor.js";
import { analyzePriceHistory } from "./price-analytics-engine.js";

test("M1 order direction follows the supplied last-three-tick rule",()=>{
  assert.equal(evaluateM1TickDirection({open:1.12000,ticks:[1.12001,1.12002,1.12003]}).order,"CALL");
  assert.equal(evaluateM1TickDirection({open:1.12003,ticks:[1.12002,1.12001,1.12000]}).order,"PUT");
  assert.equal(evaluateM1TickDirection({open:1.12000,ticks:[1.12002,1.12000,1.12001]}).order,"CALL");
  assert.equal(evaluateM1TickDirection({open:1.12003,ticks:[1.12001,1.12003,1.12002]}).order,"PUT");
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
  assert.equal(health.version,"0.6.0-price-only-multi-analysis");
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
  const captureTime=Date.now();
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
        candles:[{color:"RED",openY:10,closeY:20}],
        imageBase64:"not-used-by-price-only-backend"
      })
    });
    assert.equal(lastResponse.status,202);
  }
  const accepted=await lastResponse.json();
  assert.equal(accepted.imageReceived,false);
  assert.equal(accepted.analysis.price,prices.at(-1));
  assert.equal(accepted.analysis.priceFeed.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.nextCandlePrediction.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.scalper.signal,"WAIT");
  assert.equal(accepted.analysis.scalper.status,"WAITING_FOR_FINAL_5_SECOND_TICK");
  assert.equal(accepted.analysis.signalVisible,false);
  assert.equal(accepted.analysis.signalConditions.source,"APK_V1_PRICE_ONLY");
  assert.equal(accepted.analysis.candleFeed,undefined);
  assert.equal(accepted.analysis.visualCandlePrediction,undefined);

  const mini=await (await fetch(base+"/api/vision/miniapp")).json();
  assert.equal(mini.price,prices.at(-1));
  assert.equal(mini.chartSource,"APK_V1_PRICE_TICKS");
  assert.equal(mini.receivedCandleFrames,0);
  assert.equal(mini.analysis.scalper.signal,"WAIT");
  assert.equal(mini.ocrLatencyMs,31);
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


test("price-only analytics derives trend, pressure, indicators and levels from APK OHLC",()=>{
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

test("price-only analytics clearly labels insufficient history",()=>{
  const result=analyzePriceHistory([{open:1,high:1.1,low:.9,close:1.05}],1.05);
  assert.equal(result.status,"WARMUP");
  assert.equal(result.bars,1);
});
