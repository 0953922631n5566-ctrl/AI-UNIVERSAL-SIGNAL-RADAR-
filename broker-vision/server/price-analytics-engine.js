const finite = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

export function ema(values, period) {
  const xs = values.filter(finite).map(Number);
  if (!Number.isInteger(period) || period < 1 || xs.length < period) return null;
  const alpha = 2 / (period + 1);
  let value = xs.slice(0, period).reduce((a, b) => a + b, 0) / period;
  for (let i = period; i < xs.length; i++) value = alpha * xs[i] + (1 - alpha) * value;
  return value;
}

export function analyzePriceHistory(candles, livePrice = null) {
  const bars = (Array.isArray(candles) ? candles : []).filter(c =>
    c && [c.open,c.high,c.low,c.close].every(finite) &&
    Number(c.high) >= Math.max(Number(c.open), Number(c.close)) &&
    Number(c.low) <= Math.min(Number(c.open), Number(c.close)) &&
    Number(c.high) >= Number(c.low)
  ).slice(-200).map(c => ({...c,open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close)}));
  if (bars.length && finite(livePrice) && Number(livePrice) > 0) bars[bars.length - 1].close = Number(livePrice);
  const closedCandles = bars.filter(c => c.closed === true).slice(-100);\n  const closes = bars.map(c => c.close);
  const last = bars.at(-1);
  if (!last) return {status:"INSUFFICIENT_DATA",source:"APK_PRICE_DERIVED_OHLC",bars:0,signal:"WAIT"};
  const changes = closes.slice(1).map((v,i)=>v-closes[i]);
  const up = changes.filter(v=>v>0).length, down = changes.filter(v=>v<0).length;
  const total = up + down;
  const buyPressure = total ? Math.round(up/total*100) : 50;
  const sellPressure = 100-buyPressure;
  const e5=ema(closes,5), e9=ema(closes,9), e20=ema(closes,20), e50=ema(closes,50);
  const gains=[], losses=[];
  for(let i=1;i<closes.length;i++){const d=closes[i]-closes[i-1];gains.push(Math.max(0,d));losses.push(Math.max(0,-d));}
  const period=Math.min(14,gains.length);
  const avgGain=period?gains.slice(-period).reduce((a,b)=>a+b,0)/period:0;
  const avgLoss=period?losses.slice(-period).reduce((a,b)=>a+b,0)/period:0;
  const rsi=period?(avgGain===0&&avgLoss===0?50:avgLoss===0?100:100-100/(1+avgGain/avgLoss)):null;
  const macdSeries=[];
  for(let i=0;i<closes.length;i++){
    const sample=closes.slice(0,i+1),fast=ema(sample,12),slow=ema(sample,26);
    if(fast!==null&&slow!==null)macdSeries.push(fast-slow);
  }
  const macd=macdSeries.at(-1)??null, macdSignal=ema(macdSeries,9);
  const window=closes.slice(-20), mean=window.reduce((a,b)=>a+b,0)/window.length;
  const sd=Math.sqrt(window.reduce((a,b)=>a+(b-mean)**2,0)/window.length);
  const tr=bars.slice(1).map((c,i)=>Math.max(c.high-c.low,Math.abs(c.high-bars[i].close),Math.abs(c.low-bars[i].close)));
  const atr=tr.length?tr.slice(-14).reduce((a,b)=>a+b,0)/Math.min(14,tr.length):last.high-last.low;
  const recent=bars.slice(-20),resistance=Math.max(...recent.map(c=>c.high)),support=Math.min(...recent.map(c=>c.low));
  const body=Math.abs(last.close-last.open),range=Math.max(last.high-last.low,Number.EPSILON);
  const upperWick=last.high-Math.max(last.open,last.close),lowerWick=Math.min(last.open,last.close)-last.low;
  const patterns=[];
  if(body/range<0.1)patterns.push("DOJI_LIKE");
  if(lowerWick>body*2&&upperWick<body)patterns.push("LOWER_WICK_REJECTION");
  if(upperWick>body*2&&lowerWick<body)patterns.push("UPPER_WICK_REJECTION");
  if(bars.length>=2){
    const p=bars.at(-2),bullish=last.close>last.open,pBear=p.close<p.open;
    if(bullish&&pBear&&last.open<=p.close&&last.close>=p.open)patterns.push("BULLISH_ENGULFING");
    if(!bullish&&p.close>p.open&&last.open>=p.close&&last.close<=p.open)patterns.push("BEARISH_ENGULFING");
  }
  const trend=e5!==null&&e20!==null?(e5>e20&&last.close>e20?"UP":e5<e20&&last.close<e20?"DOWN":"SIDEWAYS"):"WARMUP";
  const momentum=changes.slice(-5).reduce((a,b)=>a+b,0);
  const volatility=atr>0?(range/atr>1.8?"HIGH":range/atr<0.55?"LOW":"NORMAL"):"UNKNOWN";
  const nearResistance=atr>0&&resistance-last.close<=atr*0.25,nearSupport=atr>0&&last.close-support<=atr*0.25;
  const score=(trend==="UP"?1:trend==="DOWN"?-1:0)+(momentum>0?1:momentum<0?-1:0)+(buyPressure>60?1:buyPressure<40?-1:0)+(rsi!==null?(rsi>55?1:rsi<45?-1:0):0);
  return {status:closedCandles.length>=3?"READY":"WARMUP",source:"APK_PRICE_DERIVED_OHLC",bars:bars.length,closedBars:closedCandles.length,closedCandles:closedCandles.slice(-3),trend,
    momentum:momentum>0?"BULLISH":momentum<0?"BEARISH":"NEUTRAL",momentumValue:Number(momentum.toPrecision(8)),
    buyPressure,sellPressure,indicators:{ema5:e5,ema9:e9,ema20:e20,ema50:e50,rsi14:rsi,macd,macdSignal,
    bollinger:{middle:mean,upper:mean+2*sd,lower:mean-2*sd},atr14:atr},volatility,
    levels:{support,resistance,nearSupport,nearResistance},candlePattern:patterns,
    wick:{upper:upperWick,lower:lowerWick,body},directionScore:score,
    signal:score>=3?"CALL":score<=-3?"PUT":"WAIT",confidence:Math.min(95,Math.round(Math.abs(score)/4*100)),
    note:"ชุดวิเคราะห์สัญญาณแท่งถัดไปใช้แท่ง M1 ที่ปิดแล้ว 3 แท่งร่วมกับทิศทาง Tick สด; EMA/RSI/MACD เป็นข้อมูลประกอบเท่านั้น · แรงซื้อขายเป็นค่าประมาณ ไม่ใช่ volume จริง"};
}
