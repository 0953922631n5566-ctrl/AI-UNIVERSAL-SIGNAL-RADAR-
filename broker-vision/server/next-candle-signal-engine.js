/** Next Candle Signal Engine: M1 price action confirmed by real APK ticks and 2s micro-candles. */
export class NextCandleSignalEngine {
  constructor() {
    this.candles=[]; this.currentCandle=null; this.ticks=[]; this.rawTicks=[];
    this.microCandles=[]; this.currentMicroCandle=null;
    this.activeSignal=null; this.lastWatchBucket=null;
  }

  onPriceTick(price,timestampMs=Date.now(),marketAnalysis=null,pricePrecision=null) {
    const p=Number(price),ts=Number(timestampMs);
    if(!Number.isFinite(p)||p<=0||!Number.isFinite(ts)||ts<=0)
      return this.getState(Number.isFinite(ts)?ts:Date.now());
    const sec=Math.floor(ts/1000),start=Math.floor(sec/60)*60,secIn=sec%60,secLeft=59-secIn;
    if(!this.currentCandle||start>this.currentCandle.startSec){
      if(this.currentCandle){this.candles.push({...this.currentCandle,closed:true});if(this.candles.length>20)this.candles.shift();}
      this.currentCandle={startSec:start,open:p,high:p,low:p,close:p,ticks:1};
      this.pricePrecision=pricePrecision!==null&&pricePrecision!==undefined&&Number.isInteger(Number(pricePrecision))?Math.max(1,Math.min(10,Number(pricePrecision))):null;
      this.ticks=[];this.lastWatchBucket=null;
    }else if(start===this.currentCandle.startSec){
      this.currentCandle.high=Math.max(this.currentCandle.high,p);
      this.currentCandle.low=Math.min(this.currentCandle.low,p);
      this.currentCandle.close=p;this.currentCandle.ticks++;
      if(pricePrecision!==null&&pricePrecision!==undefined&&Number.isInteger(Number(pricePrecision)))this.pricePrecision=Math.max(this.pricePrecision||1,Math.max(1,Math.min(10,Number(pricePrecision))));
    }else return this.getState(ts); // stale M1 tick
    this.ticks.push({price:p,ts});if(this.ticks.length>300)this.ticks.shift();
    this.rawTicks.push({price:p,timestampMs:ts});
    const rawCutoff=(start-120)*1000;
    this.rawTicks=this.rawTicks.filter(t=>t.timestampMs>=rawCutoff);

    const bucket=Math.floor(Math.floor(ts/1000)/2)*2;
    if(!this.currentMicroCandle||bucket>this.currentMicroCandle.bucketStartSec){
      if(this.currentMicroCandle)this.microCandles.push({...this.currentMicroCandle,closed:true});
      this.currentMicroCandle={bucketStartSec:bucket,startTimeMs:bucket*1000,
        open:p,high:p,low:p,close:p,tickCount:1,closed:false};
    }else if(bucket===this.currentMicroCandle.bucketStartSec){
      const m=this.currentMicroCandle;m.high=Math.max(m.high,p);m.low=Math.min(m.low,p);
      m.close=p;m.tickCount++;
    }
    // No candle is created for an empty 2-second bucket.
    const oldest=start-120;
    this.microCandles=this.microCandles.filter(c=>c.bucketStartSec>=oldest);
    if(this.currentMicroCandle&&this.currentMicroCandle.bucketStartSec<oldest)this.currentMicroCandle=null;

    if(this.activeSignal&&ts>=this.activeSignal.expiresAt)this.activeSignal=null;
    let alert=null;
    if(secLeft>=6&&secLeft<=12&&!this.activeSignal){
      const decision=this.evaluateForNextCandle();
      if(decision==="CALL"||decision==="PUT"){
        this.activeSignal={direction:decision,issuedAt:ts,expiresAt:ts+30000,targetCandleStartSec:start+60};
        alert={type:"SIGNAL",direction:decision,target:"NEXT_CANDLE",sound:true,light:true,vibrate:true};
      }
    }else if(secLeft>=13&&secLeft<=18&&!this.activeSignal){
      const key=`${start}_WATCH`;
      if(this.lastWatchBucket!==key){this.lastWatchBucket=key;
        alert={type:"WATCH",direction:null,target:"NEXT_CANDLE",sound:true,light:true,vibrate:false};}
    }
    return this.getState(ts,alert);
  }

  getMicroCandlesForWindow(){
    const bars=[...this.microCandles];
    if(this.currentMicroCandle)bars.push({...this.currentMicroCandle,closed:false});
    const start=this.currentCandle?.startSec??Math.floor(Date.now()/60000)*60;
    return bars.filter(c=>c.bucketStartSec>=start-120&&c.bucketStartSec<start+60)
      .sort((a,b)=>a.bucketStartSec-b.bucketStartSec);
  }

  evaluateForNextCandle(){
    const c=this.currentCandle;
    const recentTicks=this.ticks.slice(-5).map(t=>t.price);
    if(!c||recentTicks.length<5)return null;

    const last=recentTicks.at(-1),prev=recentTicks.at(-2);
    const precision=this.pricePrecision||Math.max(1,Math.min(10,(String(last).split(".")[1]||"").length||5));
    const tick=10**(-precision);
    const delta=last-c.open;
    const steps=recentTicks.slice(1).map((price,i)=>price-recentTicks[i]);
    const sortedSteps=steps.map(value=>Math.abs(value)).sort((x,y)=>x-y);
    const medianStep=sortedSteps[Math.floor(sortedSteps.length/2)]||tick;
    // Ignore one-tick flickers: displacement must exceed both instrument precision
    // and the recent noise level, while at least 3 of the last 4 moves agree.
    const minMove=Math.max(tick*3,medianStep*2.4);
    const average=recentTicks.reduce((sum,value)=>sum+value,0)/recentTicks.length;
    const upSteps=steps.filter(value=>value>0).length;
    const downSteps=steps.filter(value=>value<0).length;
    const directionalConsistency=Math.max(upSteps,downSteps)/steps.length;
    let candidate=delta>=minMove&&last>=average&&last>=prev&&upSteps>=3&&directionalConsistency>=0.75
      ?"CALL"
      :delta<=-minMove&&last<=average&&last<=prev&&downSteps>=3&&directionalConsistency>=0.75
        ?"PUT":null;
    if(!candidate)return null;

    const bars=this.getMicroCandlesForWindow();
    // Previous M1 micro-structure is a context filter, not a hard trend veto
    // unless the opposing pressure is clear and sustained.
    const prior=bars.filter(bar=>bar.bucketStartSec<c.startSec).slice(-60);
    if(prior.length>=5){
      const up=prior.filter(bar=>bar.close>bar.open).length;
      const down=prior.filter(bar=>bar.close<bar.open).length;
      const priorBias=(up-down)/prior.length;
      if(candidate==="CALL"&&priorBias<=-0.30)return null;
      if(candidate==="PUT"&&priorBias>=0.30)return null;
    }

    // Reject a genuine short-term counter-swing, but tolerate a single small
    // opposite micro-candle inside an otherwise directional move.
    const recent=bars.slice(-3);
    if(recent.length>=3){
      const opposing=recent.filter(bar=>candidate==="CALL"?bar.close<bar.open:bar.close>bar.open).length;
      const adverseMove=candidate==="CALL"
        ?recent[0].open-recent.at(-1).close
        :recent.at(-1).close-recent[0].open;
      if(opposing>=2&&adverseMove>=Math.max(tick*3,minMove))return null;
    }
    return candidate;
  }

  getState(nowMs=Date.now(),alertEvent=null){
    if(this.activeSignal&&nowMs>=this.activeSignal.expiresAt)this.activeSignal=null;
    const sec=Math.floor(nowMs/1000),secIn=sec%60,secLeft=59-secIn;
    let phase="IDLE",phaseLabel="รอจังหวะท้ายแท่ง";
    if(this.activeSignal&&nowMs<this.activeSignal.expiresAt){phase="SIGNAL";phaseLabel=`สัญญาณ ${this.activeSignal.direction} (ค้าง 30s สำหรับแท่งถัดไป)`;}
    else if(secLeft>=6&&secLeft<=12){phase="SIGNAL_WINDOW";phaseLabel="12 วิสุดท้าย: ยืนยันแรงส่งและออกสัญญาณแท่งถัดไป";}
    else if(secLeft>=13&&secLeft<=18){phase="WATCH_WINDOW";phaseLabel="18 วิสุดท้าย: เฝ้าระวัง";}
    const bars=this.getMicroCandlesForWindow();
    const recentMicro2s=bars.slice(-5).map(b=>({bucketStartSec:b.bucketStartSec,
      open:b.open,high:b.high,low:b.low,close:b.close,tickCount:b.tickCount,closed:b.closed}));
    return {phase,phaseLabel,secInCandle:secIn,secLeft,
      signal:this.activeSignal?this.activeSignal.direction:null,
      holdRemainingSec:this.activeSignal&&nowMs<this.activeSignal.expiresAt
        ?Math.ceil((this.activeSignal.expiresAt-nowMs)/1000):0,
      currentCandle:this.currentCandle,historyCount:this.candles.length,alert:alertEvent,
      micro2sCount:bars.length,recentMicro2s,
      tickCount:this.ticks.length,rawTickCount:this.rawTicks.length,averageLast3:this.ticks.length>=3
        ?this.ticks.slice(-3).reduce((s,t)=>s+t.price,0)/3:null,
      source:"APK_V1_REAL_TICK_M1_PLUS_MICRO2S"};
  }
}
