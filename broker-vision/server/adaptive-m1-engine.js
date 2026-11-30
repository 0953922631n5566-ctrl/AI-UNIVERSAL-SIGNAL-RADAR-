const finite = v => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const direction = n => n > 0 ? "CALL" : n < 0 ? "PUT" : "WAIT";
const average = xs => xs.length ? xs.reduce((a,b)=>a+b,0)/xs.length : 0;
function ema(values, period) {
  if (!values.length) return null;
  const k=2/(period+1); let out=values[0];
  for(let i=1;i<values.length;i++) out=values[i]*k+out*(1-k);
  return out;
}
function rsi(values, period=14) {
  if(values.length<2)return null;
  const diffs=values.slice(1).map((v,i)=>v-values[i]);
  const xs=diffs.slice(-period);
  const gains=average(xs.map(v=>Math.max(0,v))),losses=average(xs.map(v=>Math.max(0,-v)));
  if(losses===0)return gains>0?100:50;
  return 100-(100/(1+gains/losses));
}
function atr(bars, period=14) {
  if(!bars.length)return null;
  const trs=bars.map((b,i)=>{
    const prev=bars[i-1]?.close;
    return Math.max(b.high-b.low,prev===undefined?0:Math.abs(b.high-prev),prev===undefined?0:Math.abs(b.low-prev));
  });
  return average(trs.slice(-period));
}
function median(xs) {
  if(!xs.length)return 0;
  const s=[...xs].sort((a,b)=>a-b),m=Math.floor(s.length/2);
  return s.length%2?s[m]:(s[m-1]+s[m])/2;
}

/** APK V1 price-only M1 analyzer. All candles are derived from numeric APK ticks. */
export class AdaptiveM1Engine {
  constructor() { this.states = new Map(); }
  state(symbol) {
    const key=String(symbol||"UNKNOWN");
    if(!this.states.has(key)) this.states.set(key,{samples:0,wins:0,losses:0,neutral:0,
      weights:{structure:1,trend:1,momentum:1,rejection:1,breakout:1},pending:[]});
    return this.states.get(key);
  }
  observeTick(symbol,price,nowMs,precision=5,cycleId=null,closedCandle=null) {
    if(!finite(price)||!finite(nowMs)) return;
    const s=this.state(symbol),tick=10**(-clamp(Math.round(Number(precision)||5),1,10)),keep=[];
    for(const p of s.pending) {
      if(p.entryPrice===null && finite(cycleId) && Number(cycleId)>p.signalCycleId) {
        p.entryPrice=Number(price); p.entryCycleId=Number(cycleId);
      }
      if(p.entryPrice===null || !closedCandle || !finite(closedCandle.epoch) ||
        Number(closedCandle.epoch)/60000 < p.entryCycleId) { keep.push(p); continue; }
      const move=Number(closedCandle.close)-p.entryPrice;
      if(Math.abs(move)<tick) { s.neutral++; continue; }
      const actual=move>0?"CALL":"PUT",won=actual===p.order;
      s.samples++; if(won)s.wins++;else s.losses++;
      for(const [name,vote] of Object.entries(p.votes)) {
        if(vote==="WAIT")continue;
        s.weights[name]=clamp(s.weights[name]+(vote===actual?(won?0.025:0.01):-0.025),0.55,1.65);
      }
    }
    s.pending=keep;
  }
  registerSignal({symbol,order,price,nowMs,votes,precision=5,cycleId=0}) {
    if(!["CALL","PUT"].includes(order)||!finite(price)||!finite(nowMs))return;
    const s=this.state(symbol);
    s.pending.push({order,signalPrice:Number(price),entryPrice:null,signalCycleId:Number(cycleId),
      entryCycleId:null,votes:{...votes},precision:clamp(Math.round(Number(precision)||5),1,10)});
    if(s.pending.length>100)s.pending.splice(0,s.pending.length-100);
  }
  evaluate({symbol,closedCandles,ticks,price,precision=5}) {
    const s=this.state(symbol);
    const bars=(Array.isArray(closedCandles)?closedCandles:[]).filter(c=>
      c&&[c.open,c.high,c.low,c.close].every(finite)&&
      Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
      Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)).slice(-50);
    const series=(Array.isArray(ticks)?ticks:[]).filter(v=>finite(v)&&Number(v)>0).map(Number);
    const digits=clamp(Math.round(Number(precision)||5),1,10),tick=10**(-digits);
    if(bars.length<2||series.length<3||!finite(price))return {
      order:"WAIT",candidate:"WAIT",status:"WAITING_FOR_TWO_CLOSED_M1_CANDLES",
      reason:"กำลังสะสมแท่ง M1 ที่ปิดแล้วอย่างน้อย 2 แท่งและ Tick สดจาก APK V1",
      sampleCount:series.length,historicalCandles:bars.length,requiredCandles:2,
      scoreCall:0,scorePut:0,confidence:0,votes:{},source:"APK_V1_PRICE_ONLY"};
    const closes=bars.map(b=>Number(b.close)),last=bars.at(-1),prev=bars.at(-2);
    const ema5=ema(closes,5),ema13=ema(closes,13),ema21=ema(closes,21);
    const rsi14=rsi(closes,14),atr14=atr(bars,14);
    const macdFast=ema(closes,12),macdSlow=ema(closes,26);
    const macdLine=macdFast===null||macdSlow===null?null:macdFast-macdSlow;
    const macdSignal=macdLine===null?null:ema([...closes.map((_,i)=>ema(closes.slice(0,i+1),12)-ema(closes.slice(0,i+1),26))].filter(finite),9);
    const body=(Number(last.close)-Number(last.open))/Math.max(Number(last.high)-Number(last.low),tick);
    const upperWick=Number(last.high)-Math.max(Number(last.open),Number(last.close));
    const lowerWick=Math.min(Number(last.open),Number(last.close))-Number(last.low);
    const range=Math.max(Number(last.high)-Number(last.low),tick);
    const rejection=lowerWick/range>=0.58&&body>=-0.12?"CALL":
      upperWick/range>=0.58&&body<=0.12?"PUT":"WAIT";
    const priorHigh=Math.max(...bars.slice(0,-1).slice(-5).map(b=>Number(b.high)));
    const priorLow=Math.min(...bars.slice(0,-1).slice(-5).map(b=>Number(b.low)));
    const structure=Number(last.high)>Number(prev.high)&&Number(last.low)>Number(prev.low)?"CALL":
      Number(last.high)<Number(prev.high)&&Number(last.low)<Number(prev.low)?"PUT":"WAIT";
    const breakout=Number(price)>priorHigh+tick?"CALL":Number(price)<priorLow-tick?"PUT":"WAIT";
    const trend=ema5!==null&&ema13!==null&&ema5>ema13&&Number(last.close)>ema5?"CALL":
      ema5!==null&&ema13!==null&&ema5<ema13&&Number(last.close)<ema5?"PUT":"WAIT";
    const macdVote=macdLine!==null&&macdSignal!==null&&macdLine>macdSignal?"CALL":
      macdLine!==null&&macdSignal!==null&&macdLine<macdSignal?"PUT":"WAIT";
    const rsiVote=rsi14!==null&&rsi14>=54&&rsi14<=75?"CALL":
      rsi14!==null&&rsi14<=46&&rsi14>=25?"PUT":"WAIT";
    const steps=series.slice(1).map((v,i)=>v-series[i]),up=steps.filter(v=>v>0).length,down=steps.filter(v=>v<0).length;
    const net=series.at(-1)-series[0],directional=up+down;
    const consistency=directional?Math.max(up,down)/directional:0;
    const tickTrend=Math.abs(net)>=tick*2&&consistency>=0.60?direction(net):"WAIT";
    const path=steps.reduce((sum,v)=>sum+Math.abs(v),0),efficiency=path?Math.abs(net)/path:0;
    const moves=steps.map(Math.abs).filter(v=>v>0),med=median(moves);
    const outliers=moves.filter(v=>med>0&&v>Math.max(med*8,tick*12)).length;
    const tickQuality=steps.length?Math.max(0,1-outliers/steps.length):0;
    const volatility=atr14===null?"WARMING_UP":range>(atr14*2.2)?"HIGH":range<(atr14*0.35)?"LOW":"NORMAL";
    const votes={structure,trend,momentum:tickTrend,rejection,breakout,macd:macdVote,rsi:rsiVote};
    const weights={structure:1.2,trend:1.1,momentum:1,rejection:0.9,breakout:1.0,macd:0.75,rsi:0.55};
    let scoreCall=0,scorePut=0,active=0;
    for(const [name,vote] of Object.entries(votes)){if(vote==="WAIT")continue;active++;
      if(vote==="CALL")scoreCall+=weights[name];else scorePut+=weights[name];}
    const total=scoreCall+scorePut,confidence=total?Math.max(scoreCall,scorePut)/total:0;
    const margin=Math.abs(scoreCall-scorePut),candidate=active>=3&&confidence>=0.64&&margin>=0.8&&tickQuality>=0.85&&volatility!=="HIGH"?
      (scoreCall>scorePut?"CALL":"PUT"):"WAIT";
    const accuracy=s.samples?Number((s.wins/s.samples*100).toFixed(1)):null;
    const candleDirection=direction(Number(last.close)-Number(last.open));
    return {order:candidate,candidate,color:candidate==="CALL"?"GREEN":candidate==="PUT"?"RED":"OFF",
      label:candidate==="CALL"?"เขียว":candidate==="PUT"?"แดง":"รอยืนยัน",
      status:candidate==="WAIT"?"ANALYZER_QUALITY_WAIT":"APK_V1_MULTI_FACTOR_CONFIRMED",
      reason:candidate==="CALL"?"โครงสร้างราคาและแรงซื้อสนับสนุน CALL แท่ง M1 ถัดไป":
        candidate==="PUT"?"โครงสร้างราคาและแรงขายสนับสนุน PUT แท่ง M1 ถัดไป":
        "สัญญาณยังไม่ผ่านเกณฑ์คุณภาพหรือมีปัจจัยขัดแย้ง · WAIT",
      scoreCall:Number(scoreCall.toFixed(3)),scorePut:Number(scorePut.toFixed(3)),
      availableIndicators:active,requiredScore:3,confidence:Number((confidence*100).toFixed(1)),
      sampleCount:series.length,historicalCandles:bars.length,tickAnalysis:{totalTicks:series.length,upTicks:up,downTicks:down,
        directionalConsistency:Number((consistency*100).toFixed(1)),pathEfficiency:Number(efficiency.toFixed(3)),
        quality:Number((tickQuality*100).toFixed(1)),outlierMoves:outliers},
      votes,weights,learning:{samples:s.samples,wins:s.wins,losses:s.losses,neutral:s.neutral,accuracy:s.samples>=30?accuracy:null,provisionalAccuracy:accuracy,minimumSamplesForAccuracy:30},
      indicators:{ema5,ema13,ema21,rsi14,macdLine,macdSignal,atr14,body:Number(body.toFixed(3)),
        upperWick:Number((upperWick/range).toFixed(3)),lowerWick:Number((lowerWick/range).toFixed(3)),
        structure,candleDirection,priorHigh,priorLow,volatility},
      source:"APK_V1_PRICE_ONLY_DERIVED_M1",target:"NEXT_M1_CANDLE",
      confidenceMeaning:"weighted indicator agreement; not measured win rate",
      outcomeMethod:"NEXT_M1_OPEN_TO_CLOSE"};
  }
  snapshot(symbol){const s=this.state(symbol);return {samples:s.samples,wins:s.wins,losses:s.losses,
    neutral:s.neutral,accuracy:s.samples>=30?Number((s.wins/s.samples*100).toFixed(1)):null,\n    provisionalAccuracy:s.samples?Number((s.wins/s.samples*100).toFixed(1)):null,minimumSamplesForAccuracy:30,
    pending:s.pending.length,weights:{...s.weights},persistence:"IN_MEMORY_SESSION_ONLY",
    outcomeMethod:"NEXT_M1_OPEN_TO_CLOSE"};}
}
