const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Rolling 40-tick next-M1 predictor.
 * The 40 samples are a sliding window: after warm-up, every new APK price
 * replaces the oldest sample and triggers a fresh evaluation. No broker orders.
 */
export class AdaptiveM1Engine {
  constructor() { this.states = new Map(); }
  state(symbol) {
    const key=String(symbol||"UNKNOWN");
    if(!this.states.has(key)) this.states.set(key,{samples:0,wins:0,losses:0,neutral:0,
      weights:{tickDirection:1,tickConsistency:1,momentum:1,continuation:1},pending:[]});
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
        s.weights[name]=clamp(s.weights[name]+(vote===actual?(won?0.025:0.01):-0.025),0.6,1.5);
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
  evaluate({symbol,ticks,price,precision=5}) {
    const s=this.state(symbol);
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number).slice(-40);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(series.length<40||!finite(price)||Number(price)<=0) return {
      order:"WAIT",candidate:"WAIT",status:"WAITING_FOR_40_TICKS",
      reason:`กำลังสะสมราคา APK สด ${series.length}/40 Tick ก่อนเริ่มวิเคราะห์`,
      sampleCount:series.length,historicalCandles:0,requiredCandles:0,requiredTicks:40,
      scoreCall:0,scorePut:0,confidence:0,votes:{},source:"APK_LIVE_TICKS_40_WINDOW",
      tickAnalysis:{totalTicks:series.length,requiredTicks:40,ready:false}};
    const steps=series.slice(1).map((v,i)=>v-series[i]);
    const up=steps.filter(v=>v>0).length,down=steps.filter(v=>v<0).length;
    const flat=steps.length-up-down;
    const net=series.at(-1)-series[0],direction=net>0?"CALL":net<0?"PUT":"WAIT";
    const directional=up+down,consistency=directional?Math.max(up,down)/directional:0;
    const path=steps.reduce((sum,v)=>sum+Math.abs(v),0);
    const efficiency=path?Math.abs(net)/path:0;
    const lastThree=steps.slice(-3);
    const continuation=direction==="CALL"?lastThree.every(v=>v>0):
      direction==="PUT"?lastThree.every(v=>v<0):false;
    const moveEnough=Math.abs(net)>=tick*3;
    const enoughAgreement=Math.max(up,down)>=22;
    const side=direction!=="WAIT"&&moveEnough&&enoughAgreement&&consistency>=0.58&&
      efficiency>=0.25&&continuation?direction:"WAIT";
    const callVotes=side==="CALL"?4:0,putVotes=side==="PUT"?4:0;
    const votes={tickDirection:side,tickConsistency:side,momentum:side,continuation:side};
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    const reason=side==="CALL"?"40 Tick แสดงแรงซื้อเด่นและแรงส่ง 3 Tick ล่าสุดยังขึ้น · คาดการณ์แท่ง M1 ถัดไป CALL":
      side==="PUT"?"40 Tick แสดงแรงขายเด่นและแรงส่ง 3 Tick ล่าสุดยังลง · คาดการณ์แท่ง M1 ถัดไป PUT":
      "40 Tick ยังไม่ยืนยันแนวโน้มเดียวกันเพียงพอ · WAIT";
    return {
      order:side,candidate:side,color:side==="CALL"?"GREEN":side==="PUT"?"RED":"OFF",
      label:side==="CALL"?"เขียว":side==="PUT"?"แดง":"รอยืนยัน",
      reason,status:side==="WAIT"?"WAITING_FOR_40_TICK_CONFIRMATION":"NEXT_M1_40_TICK_PREDICTION",
      guarded:side==="WAIT",guardCode:side==="WAIT"?"TICK_40_CONFIRMATION_PENDING":null,
      guardReason:side==="WAIT"?reason:null,scoreCall:callVotes,scorePut:putVotes,
      availableIndicators:directional,requiredScore:3,
      confidence:side==="WAIT"?0:Number(Math.min(95,Math.round(consistency*60+efficiency*35))),
      sampleCount:series.length,historicalCandles:0,requiredCandles:0,requiredTicks:40,
      tickAnalysis:{totalTicks:series.length,requiredTicks:40,ready:true,upTicks:up,downTicks:down,flatTicks:flat,
        directionalConsistency:Number((consistency*100).toFixed(1)),
        pathEfficiency:Number(efficiency.toFixed(3)),continuation,lastThreeDirection:continuation?direction:"MIXED",
        netMove:Number(net.toFixed(digits))},
      votes,weights:{...s.weights},
      learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy},
      indicators:{tickSize:tick,netMove:Number(net.toFixed(digits)),upTicks:up,downTicks:down},
      source:"APK_LIVE_TICKS_40_WINDOW",tickInput:"ROLLING_LATEST_40_LIVE_TICKS",
      target:"NEXT_M1_CANDLE_MANUAL_ENTRY"
    };
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY"};}
}
