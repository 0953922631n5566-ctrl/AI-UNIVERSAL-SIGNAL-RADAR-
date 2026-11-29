import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";

test("Broker Vision accepts only APK price ROI data and builds M1 candles from price ticks", async (t) => {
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
  let output="";
  child.stdout.on("data",chunk=>output+=chunk.toString());
  child.stderr.on("data",chunk=>output+=chunk.toString());
  t.after(()=>child.kill("SIGTERM"));
  const base=`http://127.0.0.1:${port}`;
  let ready=false;
  for(let i=0;i<300;i++){
    if(child.exitCode!==null)break;
    try{const r=await fetch(base+"/health");if(r.ok){ready=true;break;}}catch{}
    await delay(100);
  }
  assert.equal(ready,true,`API should start: ${output}`);
  const html=await (await fetch(base+"/miniapp")).text();
  assert.match(html,/PRICE-ONLY ANALYZER/);
  const unauth=await fetch(base+"/api/vision/status");
  assert.equal(unauth.status,401);

  const installationId="d5a4a2d2-9e8d-4c0f-8f9d-3f3d8f6a4c21";
  const enrollment=await fetch(base+"/api/vision/enroll",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId})});
  assert.equal(enrollment.status,201);
  const {token}=await enrollment.json();
  assert.equal(typeof token,"string");

  let last;
  const prices=[1.120235,1.120236,1.120237,1.120238];
  for(const price of prices){
    const response=await fetch(base+"/api/vision/frame",{
      method:"POST",
      headers:{"content-type":"application/json","authorization":"Bearer "+token},
      body:JSON.stringify({width:1536,height:691,deviceTime:Date.now(),ocrLatencyMs:35,
        price,pricePrecision:6,priceReadSource:"APK_GREEN_PRICE_ROI_ONLY",
        ocr:[{text:price.toFixed(6),left:1400,top:300,right:1470,bottom:320}],candles:[]})
    });
    assert.equal(response.status,202);
    last=await response.json();
  }
  assert.equal(last.analysis.chartSource,"APK_CAPTURED_PRICE_OHLC");
  assert.equal(last.analysis.status,"PRICE_LIVE_WAIT");
  assert.equal(last.analysis.price,prices.at(-1));
  assert.equal(last.analysis.priceCandleCount,1,"ticks inside one minute build one M1 candle");
  assert.equal(last.analysis.nextCandlePrediction.status,"EMA5_HISTORY_INSUFFICIENT");
  assert.equal(last.analysis.signal,"WAIT","one M1 candle is insufficient for EMA5");
  assert.equal(last.analysis.visualCandlePrediction.status,"PRICE_ONLY_MODE");
  assert.equal(last.analysis.signalConditions.source,"APK_GREEN_PRICE_ROI_ONLY");

  const mini=await (await fetch(base+"/api/vision/miniapp")).json();
  assert.equal(mini.price,prices.at(-1));
  assert.equal(mini.ocrLatencyMs,35);
  assert.equal(mini.chartSource,"APK_CAPTURED_PRICE_OHLC");
  assert.equal(mini.analysis.candleCount,1);
  const image=await fetch(base+"/api/vision/chart-image");
  assert.equal(image.status,204,"price-only APK does not upload or store screenshots");

  const stale=await fetch(base+"/api/vision/frame",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token},
    body:JSON.stringify({width:1536,height:691,deviceTime:Date.now()-20000,price:1.2,pricePrecision:5,ocr:[],candles:[]})
  });
  assert.equal(stale.status,409,"stale APK price reads are rejected");

  const integerOnly=await fetch(base+"/api/vision/frame",{
    method:"POST",headers:{"content-type":"application/json","authorization":"Bearer "+token},
    body:JSON.stringify({width:1536,height:691,deviceTime:Date.now(),price:14,pricePrecision:0,ocr:[{text:"14",left:1400,top:300,right:1470,bottom:320}],candles:[]})
  });
  const invalid=await integerOnly.json();
  assert.equal(invalid.analysis.price,null,"integer UI labels are not accepted as a market price");
  assert.equal(invalid.analysis.signal,"WAIT");
});
