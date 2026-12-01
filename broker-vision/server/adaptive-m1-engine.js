const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Immediate APK tick-only engine.
 * Does not require closed or accumulated M1 candles.
 * Evaluates every incoming live price frame and emits one manual-entry signal
 * at the first qualifying moment in each M1 cycle.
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
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number).slice(-5);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(series.length<4||!finite(price)||Number(price)<=0) return {
      order:"WAIT",candidate:"WAIT",status:"WAITING_FOR_LIVE_TICKS",
      reason:"รอราคา APK สดอย่างน้อย 4 จุดเพื่อยืนยันแรงราคา",
      sampleCount:series.length,historicalCandles:0,requiredCandles:0,requiredTicks:4,
      scoreCall:0,scorePut:0,confidence:0,votes:{},source:"APK_LIVE_TICKS_ONLY"};
    const steps=series.slice(1).map((v,i)=>v-series[i]);
    const up=steps.filter(v=>v>0).length,down=steps.filter(v=>v<0).length;
    const net=series.at(-1)-series[0],direction=net>0?"CALL":net<0?"PUT":"WAIT";
    const directional=up+down,consistency=directional?Math.max(up,down)/directional:0;
    const path=steps.reduce((sum,v)=>sum+Math.abs(v),0);
    const efficiency=path?Math.abs(net)/path:0;
    const lastTwo=steps.slice(-2);
    const continuation=direction==="CALL"?lastTwo.every(v=>v>0):
      direction==="PUT"?lastTwo.every(v=>v<0):false;
    const moveEnough=Math.abs(net)>=tick*2;
    const enoughAgreement=Math.max(up,down)>=3;
    const side=direction!=="WAIT"&&moveEnough&&enoughAgreement&&consistency>=0.75&&
      efficiency>=0.45&&continuation?direction:"WAIT";
    const callVotes=side==="CALL"?4:0,putVotes=side==="PUT"?4:0;
    const votes={tickDirection:side,tickConsistency:side,momentum:side,continuation:side};
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    const reason=side==="CALL"?"แรงราคา APK ขึ้นต่อเนื่องและผ่านเกณฑ์ Tick · CALL ทันที":
      side==="PUT"?"แรงราคา APK ลงต่อเนื่องและผ่านเกณฑ์ Tick · PUT ทันที":
      "รอแรงราคา Tick ต่อเนื่องให้ครบเกณฑ์";
    return {
      order:side,candidate:side,color:side==="CALL"?"GREEN":side==="PUT"?"RED":"OFF",
      label:side==="CALL"?"เขียว":side==="PUT"?"แดง":"รอยืนยัน",
      reason,status:side==="WAIT"?"WAITING_FOR_TICK_CONFIRMATION":"IMMEDIATE_TICK_ORDER",
      guarded:side==="WAIT",guardCode:side==="WAIT"?"TICK_CONFIRMATION_PENDING":null,
      guardReason:side==="WAIT"?reason:null,scoreCall:callVotes,scorePut:putVotes,
      availableIndicators:directional,requiredScore:3,
      confidence:side==="WAIT"?0:100,sampleCount:series.length,
      historicalCandles:0,requiredCandles:0,requiredTicks:4,
      tickAnalysis:{totalTicks:series.length,upTicks:up,downTicks:down,
        directionalConsistency:Number((consistency*100).toFixed(1)),
        pathEfficiency:Number(efficiency.toFixed(3)),continuation,netMove:Number(net.toFixed(digits))},
      votes,weights:{...s.weights},
      learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy},
      indicators:{tickSize:tick,netMove:Number(net.toFixed(digits)),upTicks:up,downTicks:down},
      source:"APK_LIVE_TICKS_ONLY",tickInput:"LATEST_5_LIVE_TICKS",
      target:"IMMEDIATE_MANUAL_ENTRY"
    };
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY"};}
}
