const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Adaptive M1 engine: trend-aligned, persistent momentum confirmation from APK price ticks. */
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
  registerSignal({symbol,order,price,nowMs,votes,precision=5}) {
    if(!["CALL","PUT"].includes(order)||!finite(price)||!finite(nowMs))return;
    const s=this.state(symbol);
    s.pending.push({order,entryPrice:Number(price),settleAt:Number(nowMs)+30000,votes:{...votes},
      precision:clamp(Math.round(Number(precision)||5),1,10)});
    if(s.pending.length>100)s.pending.splice(0,s.pending.length-100);
  }
  evaluate({symbol,closedCandles,ticks,price,precision=5}) {
    const s=this.state(symbol);
    const bars=(Array.isArray(closedCandles)?closedCandles:[]).filter(c=>
      c&&[c.open,c.high,c.low,c.close].every(finite)&&
      Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
      Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)).slice(-2);
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(bars.length<2||series.length<8||!finite(price))return {
      order:"WAIT",candidate:"WAIT",status:"WAITING_FOR_STRONG_TICK_CONFIRMATION",
      reason:"กำลังสะสมแท่ง M1 ปิดแล้ว 2 แท่งและ Tick สดอย่างน้อย 8 จุด",
      sampleCount:series.length,historicalCandles:bars.length,requiredCandles:2,requiredTicks:8,
      scoreCall:0,scorePut:0,confidence:0,votes:{}};
    const [a,b]=bars;
    const bodyA=(Number(a.close)-Number(a.open))/Math.max(Number(a.high)-Number(a.low),tick);
    const bodyB=(Number(b.close)-Number(b.open))/Math.max(Number(b.high)-Number(b.low),tick);
    const bodyTrend=bodyA*0.4+bodyB*0.6;
    const trend=bodyTrend>0.18?"CALL":bodyTrend< -0.18?"PUT":"WAIT";
    const closeA=(Number(a.close)-Number(a.low))/Math.max(Number(a.high)-Number(a.low),tick);
    const closeB=(Number(b.close)-Number(b.low))/Math.max(Number(b.high)-Number(b.low),tick);
    const closePressure=(closeA+closeB)/2;
    const candlePressure=closePressure>=0.70?"CALL":closePressure<=0.30?"PUT":"WAIT";

    // Use the complete current-candle APK tick stream, but demand sustained directional movement.
    const firstTick=series[0],lastTick=series.at(-1),momentumMove=lastTick-firstTick;
    const steps=series.slice(1).map((value,i)=>value-series[i]);
    const up=steps.filter(value=>value>0).length,down=steps.filter(value=>value<0).length;
    const directionalSteps=up+down;
    const directionalConsistency=directionalSteps?Math.max(up,down)/directionalSteps:0;
    const netDirection=momentumMove>0?"CALL":momentumMove<0?"PUT":"WAIT";
    const pathLength=steps.reduce((sum,value)=>sum+Math.abs(value),0);
    const pathEfficiency=pathLength?Math.abs(momentumMove)/pathLength:0;
    const tickTrend=Math.abs(momentumMove)>=tick*3&&directionalConsistency>=0.70?netDirection:"WAIT";
    const momentum=tickTrend;
    const tail=steps.slice(-3);
    const tailAligned=tail.length===3&&tail.every(v=>netDirection==="CALL"?v>0:netDirection==="PUT"?v<0:false);
    const tickHigh=Math.max(...series.slice(0,-1)),tickLow=Math.min(...series.slice(0,-1));
    const recentTail=series.slice(-3),earlier=series.slice(0,-3);
    const priorDirection=earlier.length>=2?(earlier.at(-1)>earlier[0]?"CALL":earlier.at(-1)<earlier[0]?"PUT":"WAIT"):"WAIT";
    const tailDirection=recentTail.at(-1)>recentTail[0]?"CALL":recentTail.at(-1)<recentTail[0]?"PUT":"WAIT";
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
    const weightedSide=scoreCall>scorePut?"CALL":scorePut>scoreCall?"PUT":"WAIT";
    const alignedHistory=weightedSide!=="WAIT"&&(trend===weightedSide||candlePressure===weightedSide);
    const opposingReversal=reversal!== "WAIT"&&reversal!==weightedSide;
    const strongTicks=tickTrend===weightedSide&&momentum===weightedSide&&tailAligned&&
      directionalConsistency>=0.70&&pathEfficiency>=0.55&&Math.abs(momentumMove)>=tick*3;
    let guardCode=null,guardReason=null;
    if(!strongTicks){guardCode="MOMENTUM_NOT_SUSTAINED";guardReason="แรงราคา Tick ยังไม่ต่อเนื่องพอ — รอให้เคลื่อนที่ทิศเดียวกันและยืนยัน 3 Tick ล่าสุด";}
    else if(!alignedHistory){guardCode="HISTORICAL_TREND_NOT_ALIGNED";guardReason="แท่ง M1 ปิดแล้วยังไม่สนับสนุนทิศทางเดียวกับแรงราคา — WAIT";}
    else if(opposingReversal){guardCode="REVERSAL_AGAINST_SIGNAL";guardReason="พบรูปแบบกลับทิศใน Tick ล่าสุด — งดเข้าเพื่อหลีกเลี่ยงการไล่ราคาก่อนกลับตัว";}
    else if(active<3||confidence<0.70||margin<0.90){guardCode="INSUFFICIENT_CONSENSUS";guardReason="คะแนนและจำนวนตัวชี้วัดที่เห็นตรงกันยังไม่สูงพอ — WAIT";}
    const candidate=guardCode? "WAIT":weightedSide;
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    const reason=candidate==="CALL"?"แรงซื้อ Tick ต่อเนื่อง 3 จุดขึ้นไปและแท่งย้อนหลังสนับสนุน · CALL แท่งถัดไป":
      candidate==="PUT"?"แรงขาย Tick ต่อเนื่อง 3 จุดขึ้นไปและแท่งย้อนหลังสนับสนุน · PUT แท่งถัดไป":guardReason;
    return {order:candidate,candidate,color:candidate==="CALL"?"GREEN":candidate==="PUT"?"RED":"OFF",
      label:candidate==="CALL"?"เขียว":candidate==="PUT"?"แดง":"รอยืนยัน",reason,
      status:guardCode?"MOMENTUM_CONFIRMATION_WAIT": "ADAPTIVE_CONFIRMED_ORDER",
      guarded:Boolean(guardCode),guardCode,guardReason,
      scoreCall:Number(scoreCall.toFixed(3)),scorePut:Number(scorePut.toFixed(3)),
      availableIndicators:active,requiredScore:3,confidence:Number((confidence*100).toFixed(1)),
      sampleCount:series.length,historicalCandles:2,
      tickAnalysis:{totalTicks:series.length,upTicks:up,downTicks:down,
        directionalConsistency:Number((directionalConsistency*100).toFixed(1)),
        pathEfficiency:Number(pathEfficiency.toFixed(3)),tailAligned,tickHigh,tickLow},
      votes,weights:{...s.weights},learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy},
      indicators:{bodyTrend:Number(bodyTrend.toFixed(3)),closePressure:Number(closePressure.toFixed(3)),
        momentum:Number(momentumMove.toFixed(digits)),priorHigh,priorLow},
      source:"APK_V1_FULL_M1_TICK_STREAM_PLUS_TWO_CLOSED_CANDLES",
      tickInput:"ALL_VALID_TICKS_IN_CURRENT_M1",target:"NEXT_M1_CANDLE"};
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY"};}
}
