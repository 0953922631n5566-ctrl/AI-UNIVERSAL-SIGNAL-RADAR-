const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** #303 adaptive M1 engine with current-candle early-entry confirmation from the first 25 seconds. */
export class AdaptiveM1Engine {
  constructor() { this.states = new Map(); }
  state(symbol) {
    const key=String(symbol||"UNKNOWN");
    if(!this.states.has(key)) this.states.set(key,{samples:0,wins:0,losses:0,neutral:0,
      weights:{trend:1,candlePressure:1,tickTrend:1,momentum:1,reversal:1,breakout:1},pending:[]});
    return this.states.get(key);
  }
  observeTick(symbol,price,nowMs,precision=5) {
    if(!finite(price)||!finite(nowMs)) return;
    const s=this.state(symbol),tick=10**(-clamp(Math.round(Number(precision)||5),1,10)),keep=[];
    for(const p of s.pending) {
      if(Number(nowMs)<p.settleAt){keep.push(p);continue;}
      const move=Number(price)-p.entryPrice;
      if(Math.abs(move)<tick){s.neutral++;continue;}
      const actual=move>0?"CALL":"PUT",won=actual===p.order;
      s.samples++;if(won)s.wins++;else s.losses++;
      for(const [name,vote] of Object.entries(p.votes)) {
        if(vote==="WAIT")continue;
        s.weights[name]=clamp(s.weights[name]+(vote===actual?(won?0.035:0.015):-0.035),0.55,1.65);
      }
    }
    s.pending=keep;
  }
  registerSignal({symbol,order,price,nowMs,votes,precision=5,settleAtMs}) {
    if(!["CALL","PUT"].includes(order)||!finite(price)||!finite(nowMs))return;
    const s=this.state(symbol);
    s.pending.push({order,entryPrice:Number(price),settleAt:finite(settleAtMs)?Math.max(Number(nowMs),Number(settleAtMs)):Number(nowMs)+30000,votes:{...votes},
      precision:clamp(Math.round(Number(precision)||5),1,10)});
    if(s.pending.length>100)s.pending.splice(0,s.pending.length-100);
  }
  evaluate({symbol,closedCandles,ticks,price,precision=5}) {
    const s=this.state(symbol);
    // Use the still-forming candle only. A prior candle must never delay or redirect
    // an entry intended for the candle currently being analyzed.
    const bars=(Array.isArray(closedCandles)?closedCandles:[]).filter(c=>
      c&&[c.open,c.high,c.low,c.close].every(finite)&&
      Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
      Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)).slice(-1);
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number).slice(-120);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(bars.length<1||series.length<8||!finite(price)||Number(price)<=0)return {
      order:"WAIT",candidate:"WAIT",status:series.length<8?"WAITING_FOR_8_CURRENT_CANDLE_TICKS":"WAITING_FOR_CURRENT_M1_CANDLE",
      reason:series.length<8?`กำลังสะสม Tick ของแท่งที่กำลังวิ่ง ${series.length}/8 จุด`:"กำลังรอราคาแท่ง M1 ปัจจุบันจาก APK",
      sampleCount:series.length,requiredTicks:8,candleCount:bars.length,historicalCandles:0,requiredCandles:1,currentCandleIncluded:true,
      scoreCall:0,scorePut:0,confidence:0,votes:{},source:"APK_V1_CURRENT_CANDLE_LIVE_TICKS_0_25S",
      tickAnalysis:{totalTicks:series.length,requiredTicks:8,ready:false}};
    const candle=bars[0],open=Number(candle.open),current=Number(price);
    const high=Math.max(Number(candle.high),current),low=Math.min(Number(candle.low),current);
    const range=Math.max(high-low,tick);
    const bodyTrend=(current-open)/range;
    const trend=bodyTrend>=0.12?"CALL":bodyTrend<=-0.12?"PUT":"WAIT";
    const closePressure=(current-low)/range;
    const candlePressure=closePressure>=0.68?"CALL":closePressure<=0.32?"PUT":"WAIT";

    // Tick momentum is computed only from prices captured since this M1 candle opened.
    const firstTick=series[0],lastTick=series.at(-1),momentumMove=lastTick-firstTick;
    const steps=series.slice(1).map((value,i)=>value-series[i]);
    const up=steps.filter(value=>value>0).length,down=steps.filter(value=>value<0).length;
    const directionalSteps=up+down;
    const directionalConsistency=directionalSteps?Math.max(up,down)/directionalSteps:0;
    const netDirection=momentumMove>0?"CALL":momentumMove<0?"PUT":"WAIT";
    const tickTrend=Math.abs(momentumMove)>=tick*2&&directionalConsistency>=0.60?netDirection:"WAIT";
    const momentum=Math.abs(momentumMove)>=tick*2&&directionalConsistency>=0.60?netDirection:"WAIT";
    const pathLength=steps.reduce((sum,value)=>sum+Math.abs(value),0);
    const pathEfficiency=pathLength?Math.abs(momentumMove)/pathLength:0;

    // Stability guards: avoid issuing an order while price chops around the candle
    // open, gives back too much of its impulse, or prints a fresh opposing rejection.
    const openSides=series.map(v=>Math.sign(v-open)).filter(v=>v!==0);
    let openCrossings=0;
    for(let i=1;i<openSides.length;i++) if(openSides[i]!==openSides[i-1]) openCrossings++;
    const direction=momentumMove>0?"CALL":momentumMove<0?"PUT":"WAIT";
    const directionalExtreme=direction==="CALL"?Math.max(...series):direction==="PUT"?Math.min(...series):open;
    const impulse=Math.abs(directionalExtreme-open);
    const giveback=direction==="CALL"?Math.max(0,directionalExtreme-current):
      direction==="PUT"?Math.max(0,current-directionalExtreme):0;
    const retracementRatio=impulse>0?giveback/impulse:0;
    const priorTicks=series.slice(0,-3),recentTail=series.slice(-3);
    const priorDirection=priorTicks.length>=2?(priorTicks.at(-1)>priorTicks[0]?"CALL":priorTicks.at(-1)<priorTicks[0]?"PUT":"WAIT"):"WAIT";
    const tailDirection=recentTail.length>=2?(recentTail.at(-1)>recentTail[0]?"CALL":recentTail.at(-1)<recentTail[0]?"PUT":"WAIT"):"WAIT";
    const tickHigh=Math.max(...series.slice(0,-1)),tickLow=Math.min(...series.slice(0,-1));
    const reversal=priorDirection==="CALL"&&tailDirection==="PUT"&&tickHigh-current>=tick*2?"PUT":
      priorDirection==="PUT"&&tailDirection==="CALL"&&current-tickLow>=tick*2?"CALL":"WAIT";
    const breakout=current>tickHigh+tick?"CALL":current<tickLow-tick?"PUT":"WAIT";

    const votes={trend,candlePressure,tickTrend,momentum,reversal,breakout};
    const opposingTail=direction!=="WAIT"&&tailDirection!=="WAIT"&&tailDirection!==direction;
    const chopGuard=openCrossings>2;
    const pullbackGuard=impulse>=tick*3&&retracementRatio>=0.45&&giveback>=tick*2;
    const rejectionGuard=opposingTail&&giveback>=tick*2;
    const weakPathGuard=pathEfficiency<0.42||directionalConsistency<0.60;
    const guardCode=chopGuard?"OPEN_PRICE_CHOP":pullbackGuard?"STRONG_PULLBACK":
      rejectionGuard?"OPPOSING_REJECTION":weakPathGuard?"UNSTABLE_TICK_FLOW":null;
    const guarded=Boolean(guardCode);
    const guardReason=guardCode==="OPEN_PRICE_CHOP"?"ราคาแกว่งข้ามเส้น Open หลายครั้ง · รอทิศทางนิ่ง":
      guardCode==="STRONG_PULLBACK"?"แรงย่อสวนกินระยะวิ่งไปมาก · รอแรงหลักกลับมายืนยัน":
      guardCode==="OPPOSING_REJECTION"?"พบ Tick ล่าสุดดีดสวนแรง · รอการยืนยันใหม่":
      guardCode==="UNSTABLE_TICK_FLOW"?"แรง Tick ยังไม่ต่อเนื่องพอ · รอความชัดเจน":"";
    let scoreCall=0,scorePut=0,active=0;
    for(const [name,vote] of Object.entries(votes)){
      if(vote==="WAIT")continue;
      active++;
      if(vote==="CALL")scoreCall+=s.weights[name];else scorePut+=s.weights[name];
    }
    const total=scoreCall+scorePut,confidence=total?Math.max(scoreCall,scorePut)/total:0;
    const margin=Math.abs(scoreCall-scorePut);
    const candidate=!guarded&&active>=2&&confidence>=0.62&&margin>=0.45?(scoreCall>scorePut?"CALL":"PUT"):"WAIT";
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    return {order:candidate,candidate,color:candidate==="CALL"?"GREEN":candidate==="PUT"?"RED":"OFF",
      label:candidate==="CALL"?"เขียว":candidate==="PUT"?"แดง":"รอยืนยัน",
      status:candidate==="WAIT"?(guarded?"CURRENT_CANDLE_STABILITY_GUARD":"CURRENT_CANDLE_CONFIRMATION_WAIT"):"CURRENT_CANDLE_IMMEDIATE_SIGNAL",
      guarded,guardCode,guardReason,
      reason:candidate==="CALL"?"ราคาและ Tick สดของแท่ง M1 ปัจจุบันยืนยันขาขึ้น · CALL แท่งนี้ทันที":
        candidate==="PUT"?"ราคาและ Tick สดของแท่ง M1 ปัจจุบันยืนยันขาลง · PUT แท่งนี้ทันที":
        guarded?guardReason:"Tick ของแท่งปัจจุบันยังยืนยันไม่ตรงกันพอ · WAIT",
      scoreCall:Number(scoreCall.toFixed(3)),scorePut:Number(scorePut.toFixed(3)),
      availableIndicators:active,requiredScore:2,confidence:Number((confidence*100).toFixed(1)),
      sampleCount:series.length,requiredTicks:8,candleCount:1,historicalCandles:0,requiredCandles:1,currentCandleIncluded:true,
      tickAnalysis:{totalTicks:series.length,requiredTicks:8,ready:true,upTicks:up,downTicks:down,
        directionalConsistency:Number((directionalConsistency*100).toFixed(1)),pathEfficiency:Number(pathEfficiency.toFixed(3)),
        openCrossings,retracementRatio:Number(retracementRatio.toFixed(3)),giveback:Number(giveback.toFixed(digits)),tickHigh,tickLow},
      votes,weights:{...s.weights},
      learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy},
      indicators:{currentCandleOpen:open,currentPrice:current,bodyTrend:Number(bodyTrend.toFixed(3)),
        closePressure:Number(closePressure.toFixed(3)),momentum:Number(momentumMove.toFixed(digits)),tickTrend,priorHigh:tickHigh,priorLow:tickLow},
      source:"APK_V1_CURRENT_CANDLE_LIVE_TICKS_0_25S",tickInput:"CURRENT_M1_CANDLE_TICKS_0_25S",target:"CURRENT_M1_CANDLE"};
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY"};}
}
