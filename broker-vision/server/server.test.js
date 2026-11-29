import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";

test("vision API joins APK1 live price with synchronized APK2 candle frames", async (t) => {
  const probe = net.createServer();
  await new Promise((resolve,reject)=>{probe.once("error",reject);probe.listen(0,"127.0.0.1",resolve);});
  const port = probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const serverPath = new URL("./server.js",import.meta.url).pathname;
  const child = spawn(process.execPath,[serverPath],{
    cwd:new URL(".",import.meta.url).pathname,
    env:{...process.env,PORT:String(port),VISION_API_TOKEN:"test-token",VISION_DEMO_ENROLLMENT:"true"},
    stdio:["ignore","pipe","pipe"]
  });
  let childOutput="";
  child.stdout.on("data",chunk=>{childOutput+=chunk.toString();});
  child.stderr.on("data",chunk=>{childOutput+=chunk.toString();});
  t.after(()=>{child.kill("SIGTERM");});
  const base = `http://127.0.0.1:${port}`;
  let ready=false;
  for(let i=0;i<300;i++){
    if(child.exitCode!==null)break;
    try{const response=await fetch(base+"/health");if(response.ok){ready=true;break;}}catch{}
    await delay(100);
  }
  assert.equal(ready,true,`API should start; child output: ${childOutput}`);

  const miniapp=await fetch(base+"/miniapp");
  assert.equal(miniapp.status,200);
  assert.match(await miniapp.text(),/LIVE PRICE · APK ONLY · M1/);

  const unauth=await fetch(base+"/api/vision/status");
  assert.equal(unauth.status,401);
  const installationId="d5a4a2d2-9e8d-4c0f-8f9d-3f3d8f6a4c21";
  const enrollment=await fetch(base+"/api/vision/enroll",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId})});
  assert.equal(enrollment.status,201);
  const enrolled=await enrollment.json();
  assert.equal(typeof enrolled.token,"string");
  assert.ok(enrolled.token.length>=64);
  assert.equal(enrolled.reused,false);
  const retryEnrollment=await fetch(base+"/api/vision/enroll",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId})});
  assert.equal(retryEnrollment.status,200,"retries from the same installation reuse the active token");
  const retried=await retryEnrollment.json();
  assert.equal(retried.token,enrolled.token);
  assert.equal(retried.reused,true);
  const invalidEnrollment=await fetch(base+"/api/vision/enroll",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
  assert.equal(invalidEnrollment.status,400,"enrollment must include a stable installation ID");

  const candles=Array.from({length:6},(_,i)=>{const closeY=110-i*8;return {color:"GREEN",openY:closeY+28,closeY,highY:closeY-5,lowY:closeY+33};});
  const apk2Candles=Array.from({length:6},(_,i)=>({x:100+i*35,xLeft:96+i*35,xRight:104+i*35,pixelWidth:9,color:"GREEN",openY:160-i*5,closeY:130-i*5,highY:130-i*5,lowY:160-i*5,bodyHeight:30}));
  const imageBase64="/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAH/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oACAEBAAE/AIQ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwB//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9k=";
  let last;
  for(let i=0;i<4;i++){
    const frameTime=Date.now();
    const response=await fetch(base+"/api/vision/frame",{
      method:"POST",
      headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
      body:JSON.stringify({width:1536,height:691,symbol:"EUR/USD",timeframe:"1M",deviceTime:frameTime,ocrLatencyMs:42,price:1.120235+i*0.000001,pricePrecision:6,axisPrices:[{price:1.122,y:100},{price:1.118,y:500}],imageBase64:i===3?imageBase64:undefined,ocr:[{text:"EUR/USD",left:200,top:100,right:300,bottom:120},{text:(1.120235+i*0.000001).toFixed(6),left:1400,top:300,right:1470,bottom:320}],candles})
    });
    assert.equal(response.status,202);
    last=await response.json();
    assert.equal(last.imageReceived,i===3,"screenshot bytes are optional and the latest test frame includes one");
    const candleResponse=await fetch(base+"/api/vision/candle-frame",{
      method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
      body:JSON.stringify({captureSource:"APK2_CANDLE_ONLY",width:1536,height:691,deviceTime:frameTime,
        sessionId:"test-apk2",frameId:"candle-"+i,candles:apk2Candles,candleRegion:{left:100,top:80,right:500,bottom:600}})
    });
    assert.equal(candleResponse.status,202,"APK2 candle-only frames are accepted independently of APK1 OCR");
    last=await candleResponse.json();
  }
  assert.equal(last.analysis.nextCandlePrediction.signal,"CALL","three aligned APK price samples enable the short-term momentum fallback");
  assert.equal(last.analysis.nextCandlePrediction.status,"MOMENTUM_FALLBACK_SIGNAL");
  assert.equal(last.analysis.priceCandles.length,1);
  assert.equal(last.analysis.status,last.analysis.entryWindowOpen?"DUAL_SOURCE_CONFIRMED":"DUAL_SOURCE_WAIT");
  assert.equal("score" in last.analysis,false,"signal decisions must not expose or depend on a score");
  assert.equal(last.analysis.signal,last.analysis.entryWindowOpen?"CALL":"WAIT","manual signal is gated by the first 25 seconds of the M1 candle");
  assert.equal(last.analysis.signalConditions.passed,last.analysis.entryWindowOpen);
  assert.equal(last.analysis.priceFeed.source,"APK1_PRICE_ONLY");
  assert.equal(last.analysis.candleFeed.source,"APK2_CANDLE_ONLY");
  assert.equal(last.analysis.signalConditions.signalsAgree,true);

  const staleCapture=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
    body:JSON.stringify({width:1536,height:691,symbol:"UNKNOWN",timeframe:"UNKNOWN",deviceTime:Date.now()-20000,
      price:1.12345,pricePrecision:5,ocr:[{text:"1.12345",left:1400,top:300,right:1470,bottom:320}],candles:[]})
  });
  assert.equal(staleCapture.status,409,"stale APK captures must be rejected");

  const publicState=await (await fetch(base+"/api/vision/public")).json();
  assert.equal("imageDataUri" in publicState,false,"public status must not expose broker screenshots");
  const miniResponse=await fetch(base+"/api/vision/miniapp");
  const miniState=await miniResponse.json();
  assert.equal(miniResponse.status,200);
  assert.equal(miniState.price,1.120238);
  assert.equal(typeof miniState.captureTime,"string","Mini App exposes the original APK capture timestamp");
  assert.equal(typeof miniState.captureLatencyMs,"number","Mini App exposes measured capture-to-server latency when clocks are aligned");
  assert.equal(miniState.ocrLatencyMs,42,"Mini App exposes APK OCR processing latency");
  assert.equal(miniState.analysis.nextCandlePrediction.signal,"CALL","Mini App forwards the early momentum prediction even after the entry window closes");
  assert.equal(miniState.priceCandles.length,1);
  assert.equal(miniState.chartSource,"APK2_CANDLE_ROI_PLUS_APK1_LIVE_PRICE");
  assert.equal(miniState.candleFeed.source,"APK2_CANDLE_ONLY");
  assert.equal(miniState.analysis.signal,miniState.analysis.entryWindowOpen?"CALL":"WAIT","Mini App requires synchronized APK1 price and APK2 candle agreement");
  assert.equal("imageDataUri" in miniState,false,"Mini App polling must not transfer the screenshot image");
  const chartImage=await fetch(base+"/api/vision/chart-image");
  assert.equal(chartImage.status,200);
  assert.ok((chartImage.headers.get("content-type")||"").includes("image/jpeg"));
  assert.ok((await chartImage.arrayBuffer()).byteLength>75);

  const badOcr=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer "+enrolled.token},
    body:JSON.stringify({width:1536,height:691,symbol:"RENDER",timeframe:"UNKNOWN",deviceTime:Date.now(),
      price:14,pricePrecision:0,ocr:[{text:"RENDER",left:100,top:80,right:260,bottom:110},
        {text:"14",left:1400,top:300,right:1460,bottom:320}],candles:[]})
  });
  const badOcrBody=await badOcr.json();
  assert.equal(badOcrBody.analysis.signal,"WAIT","arbitrary page text and integer labels must never create CALL/PUT");
  assert.equal(badOcrBody.analysis.status,"PRICE_UNREADABLE");

  const switched=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({width:1536,height:691,symbol:"UNKNOWN",timeframe:"UNKNOWN",deviceTime:Date.now(),
      price:150.10,pricePrecision:2,ocr:[{text:"150.10",left:1400,top:300,right:1470,bottom:320}],candles:[]})
  });
  const switchedBody=await switched.json();
  assert.equal(switchedBody.analysis.signal,"WAIT","signals require a valid yellow-box ROI with candles inside it");
  assert.equal(switchedBody.analysis.price,150.10,"decimal prices are accepted without a recognized pair name");
  assert.equal(switchedBody.analysis.priceSamples,1,"price history from a different chart scale must not be mixed");
  assert.equal(switchedBody.analysis.nextCandlePrediction.status,"PULLBACK_SAMPLES_INSUFFICIENT");

  const visualBars=Array.from({length:5},(_,i)=>({
    x:100+i*35,xLeft:96+i*35,xRight:104+i*35,pixelWidth:9,color:"GREEN",
    openY:150-i*2,closeY:120-i*2,highY:120-i*2,lowY:150-i*2,bodyHeight:30
  }));
  const visualTime=Date.now();
  const visualCandleResponse=await fetch(base+"/api/vision/candle-frame",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({captureSource:"APK2_CANDLE_ONLY",width:1536,height:691,deviceTime:visualTime,
      candles:visualBars,candleRegion:{left:100,top:80,right:900,bottom:600}})
  });
  assert.equal(visualCandleResponse.status,202);
  const visualResponse=await fetch(base+"/api/vision/frame",{
    method:"POST",
    headers:{"content-type":"application/json","authorization":"Bearer test-token"},
    body:JSON.stringify({width:1536,height:691,symbol:"UNKNOWN",timeframe:"UNKNOWN",deviceTime:visualTime,
      price:150.11,pricePrecision:2,ocr:[],candles:[],candleLookback:5})
  });
  assert.equal(visualResponse.status,202);
  const visualBody=await visualResponse.json();
  assert.ok(["WAIT","CALL","PUT"].includes(visualBody.analysis.signal),"Yellow Box analyzer returns a valid next-candle state");
  assert.equal(visualBody.analysis.visualCandlePrediction.status,"ROI_NEXT_CANDLE_PREDICTED");
  assert.equal(visualBody.analysis.chartSource,"APK2_CANDLE_ROI_PLUS_APK1_LIVE_PRICE");
  assert.equal(visualBody.analysis.nextCandlePrediction.status,"PULLBACK_SAMPLES_INSUFFICIENT");
  assert.equal(visualBody.analysis.scalper.source,"APK_CAPTURED_PRICE_ONLY");
  assert.equal(visualBody.analysis.latestCandleState,"UNCONFIRMED");
});