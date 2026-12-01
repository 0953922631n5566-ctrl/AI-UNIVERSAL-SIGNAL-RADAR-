const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** #303 adaptive M1 engine with rolling 40-live-Tick confirmation inside the current M1 candle. */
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
    const bars=(Array.isArray(closedCandles)?closedCandles:[]).filter(c=>
      c&&[c.open,c.high,c.low,c.close].every(finite)&&
      Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
      Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)).slice(-2);
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number).slice(-40);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(bars.length<1||series.length<40||!finite(price)||Number(price)<=0)return {
      order:"WAIT",candidate:"WAIT",status:series.length<40?"WAITING_FOR_40_TICKS":"WAITING_FOR_TWO_CLOSED_M1_CANDLES",
      reason:series.length<40?`กำลังสะสมราคา APK สด ${series.length}/40 Tick`:"กำลังรอข้อมูลแท่ง M1 ปัจจุบัน",
      sampleCount:series.length,requiredTicks:40,candleCount:bars.length,historicalCandles:Math.max(0,bars.length-1),requiredCandles:1,currentCandleIncluded:true,
      scoreCall:0,scorePut:0,confidence:0,votes:{},source:"APK_V1_INTRABAR_40_TICKS_CURRENT_M1",
      tickAnalysis:{totalTicks:series.length,requiredTicks:40,ready:false}};
    const a=bars.length>=2?bars.at(-2):bars[0],b=bars.at(-1);
    const bodyA=(Number(a.close)-Number(a.open))/Math.max(Number(a.high)-Number(a.low),tick);
    const bodyB=(Number(b.close)-Number(b.open))/Math.max(Number(b.high)-Number(b.low),tick);
    const bodyTrend=bodyA*0.4+bodyB*0.6;
    const trend=bodyTrend>0.12?"CALL":bodyTrend< -0.12?"PUT":"WAIT";
    const closeA=(Number(a.close)-Number(a.low))/Math.max(Number(a.high)-Number(a.low),tick);
    const closeB=(Number(b.close)-Number(b.low))/Math.max(Number(b.high)-Number(b.low),tick);
    const closePressure=(closeA+closeB)/2;
    const candlePressure=closePressure>=0.68?"CALL":closePressure<=0.32?"PUT":"WAIT";
    // Analyze the latest 40 valid APK price updates across M1 boundaries as a sliding window.
    const firstTick=series[0],lastTick=series.at(-1),momentumMove=lastTick-firstTick;
    const steps=series.slice(1).map((value,i)=>value-series[i]);
    const up=steps.filter(value=>value>0).length;
    const down=steps.filter(value=>value<0).length;
    const directionalSteps=up+down;
    const directionalConsistency=directionalSteps?Math.max(up,down)/directionalSteps:0;
    const netDirection=momentumMove>0?"CALL":momentumMove<0?"PUT":"WAIT";
    const tickTrend=Math.abs(momentumMove)>=tick*2&&directionalConsistency>=0.60?netDirection:"WAIT";
    const momentum=Math.abs(momentumMove)>=tick*2&&directionalConsistency>=0.60?netDirection:"WAIT";
    const pathLength=steps.reduce((sum,value)=>sum+Math.abs(value),0);
    const pathEfficiency=pathLength?Math.abs(momentumMove)/pathLength:0;
    const tickHistory=series.slice(0,-1);
    const tickHigh=tickHistory.length?Math.max(...tickHistory):firstTick,tickLow=tickHistory.length?Math.min(...tickHistory):firstTick;
    const recentTail=series.slice(-Math.min(3,series.length));
    const earlier=series.slice(0,-recentTail.length);
    const priorDirection=earlier.length>=2?(earlier.at(-1)>earlier[0]?"CALL":earlier.at(-1)<earlier[0]?"PUT":"WAIT"):"WAIT";
    const tailDirection=recentTail.length>=2?(recentTail.at(-1)>recentTail[0]?"CALL":recentTail.at(-1)<recentTail[0]?"PUT":"WAIT"):"WAIT";
    const reversal=priorDirection==="CALL"&&tailDirection==="PUT"&&tickHigh-lastTick>=tick*2?"PUT":
      priorDirection==="PUT"&&tailDirection==="CALL"&&lastTick-tickLow>=tick*2?"CALL":"WAIT";
    const priorHigh=Math.max(Number(a.high),Number(b.high)),priorLow=Math.min(Number(a.low),Number(b.low));
    const breakout=Number(price)>priorHigh+tick||Number(price)>tickHigh+tick?"CALL":
      Number(price)<priorLow-tick||Number(price)<tickLow-tick?"PUT":"WAIT";
    const votes={trend,candlePressure,tickTrend,momentum,reversal,breakout};
    let scoreCall=0,scorePut=0,active=0;
    for(const [name,vote] of Object.entries(votes)){if(vote==="WAIT")continue;active++;
      if(vote==="CALL")scoreCall+=s.weights[name];else scorePut+=s.weights[name];}
    const total=scoreCall+scorePut,confidence=total?Math.max(scoreCall,scorePut)/total:0;
    const margin=Math.abs(scoreCall-scorePut);
    const candidate=active>=2&&confidence>=0.62&&margin>=0.45?(scoreCall>scorePut?"CALL":"PUT"):"WAIT";
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    return {order:candidate,candidate,color:candidate==="CALL"?"GREEN":candidate==="PUT"?"RED":"OFF",
      label:candidate==="CALL"?"เขียว":candidate==="PUT"?"แดง":"รอยืนยัน",
      status:candidate==="WAIT"?"ADAPTIVE_CONFIRMATION_WAIT":"ADAPTIVE_CONFIRMED_ORDER",
      reason:candidate==="CALL"?"แท่ง M1 ที่กำลังวิ่งและ Tick สดสนับสนุนขาขึ้น · CALL ภายในแท่งนี้":
        candidate==="PUT"?"แท่ง M1 ที่กำลังวิ่งและ Tick สดสนับสนุนขาลง · PUT ภายในแท่งนี้":
        "คะแนนจากแท่งย้อนหลัง 2 แท่งและ Tick สดยังไม่ตรงกันพอ · WAIT",
      scoreCall:Number(scoreCall.toFixed(3)),scorePut:Number(scorePut.toFixed(3)),
      availableIndicators:active,requiredScore:2,confidence:Number((confidence*100).toFixed(1)),
      sampleCount:series.length,requiredTicks:40,candleCount:bars.length,historicalCandles:Math.max(0,bars.length-1),requiredCandles:1,currentCandleIncluded:true,tickAnalysis:{totalTicks:series.length,requiredTicks:40,ready:true,upTicks:up,downTicks:down,directionalConsistency:Number((directionalConsistency*100).toFixed(1)),pathEfficiency:Number(pathEfficiency.toFixed(3)),tickHigh,tickLow},votes,weights:{...s.weights},
      learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy},
      indicators:{bodyTrend:Number(bodyTrend.toFixed(3)),closePressure:Number(closePressure.toFixed(3)),
        momentum:Number(momentumMove.toFixed(digits)),priorHigh,priorLow},
      source:"APK_V1_INTRABAR_40_TICKS_CURRENT_M1",tickInput:"ROLLING_LATEST_40_VALID_APK_TICKS",target:"CURRENT_M1_CANDLE"};
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY"};}
}
