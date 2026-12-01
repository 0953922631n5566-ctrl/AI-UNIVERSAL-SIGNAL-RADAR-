const finite = value => value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

export function getM1CycleWindow(deviceTimeMs) {
  if (!finite(deviceTimeMs)) return { cycleId:null, elapsedMs:null, elapsedSeconds:null, secondsToNextCandle:null, phase:"WAITING", active:false, watch:false };
  const timestamp=Number(deviceTimeMs);
  const elapsedMs=((timestamp%60000)+60000)%60000;
  const elapsedSeconds=Math.floor(elapsedMs/1000);
  return {
    cycleId:Math.floor(timestamp/60000),
    elapsedMs,
    elapsedSeconds,
    secondsToNextCandle:Math.max(0,Math.ceil((60000-elapsedMs)/1000)),
    phase:"LIVE",
    active:true,
    watch:false
  };
}

export function getM1AlertPhase(secondsToNextCandle) {
  if (!finite(secondsToNextCandle)) return "MONITOR";
  const seconds = Number(secondsToNextCandle);
  if (seconds <= 5 && seconds >= 1) return "ANALYZE";
  if (seconds <= 10 && seconds >= 6) return "WATCH";
  return "MONITOR";
}

export function createM1HeldSignal(signal, cycleId, nowMs, holdMs = 30_000) {
  if (!["CALL", "PUT"].includes(signal) || !finite(nowMs) || !finite(holdMs) || Number(holdMs) <= 0) return null;
  return {
    signal,
    cycleId,
    triggeredAt: Number(nowMs),
    expiresAt: Number(nowMs) + Number(holdMs)
  };
}

export function getActiveM1HeldSignal(heldSignal, nowMs) {
  if (!heldSignal || !finite(nowMs) || Number(nowMs) >= Number(heldSignal.expiresAt)) return null;
  return {
    ...heldSignal,
    remainingHoldSec: Math.max(0, Math.ceil((Number(heldSignal.expiresAt) - Number(nowMs)) / 1000))
  };
}

export function calculateEma(values, period=5) {
  const series=(Array.isArray(values)?values:[]).filter(finite).map(Number);
  if(!Number.isInteger(period)||period<1||series.length<period)return null;
  const alpha=2/(period+1);
  let ema=series.slice(0,period).reduce((sum,value)=>sum+value,0)/period;
  for(let i=period;i<series.length;i++)ema=series[i]*alpha+ema*(1-alpha);
  return ema;
}

function calculateWarmupEma(values, period=5) {
  const series=(Array.isArray(values)?values:[]).filter(finite).map(Number);
  if(!Number.isInteger(period)||period<1||series.length<2)return null;
  const alpha=2/(period+1);
  let ema=series[0];
  for(let i=1;i<series.length;i++)ema=series[i]*alpha+ema*(1-alpha);
  return ema;
}

/** Price-only M1 predictor: EMA5 direction plus confirmation from the prior M1 close
 * and current M1 open. The live APK price is the final input; no screenshot/candle pixels
 * or external market feed participate in this rule.
 */
export function predictNextCandle({candles,price,currentCandleOpen=null}) {
  if(!finite(price)||Number(price)<=0)
    return {signal:"WAIT",status:"PRICE_UNREADABLE",reason:"ยังไม่ได้รับราคาตัวเลขจาก APK",source:"APK_CAPTURED_PRICE_OHLC"};
  const series=(Array.isArray(candles)?candles:[]).filter(c=>
    c&&[c.open,c.high,c.low,c.close].every(finite)&&
    Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
    Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&
    Number(c.high)>=Number(c.low)
  ).slice(-100);
  // Three M1 candles provide two completed closes plus the live candle. During
  // startup, use a clearly-labelled recursive EMA5 warm-up instead of forcing
  // the user to wait for five full minutes of history.
  if(series.length<3)
    return {signal:"WAIT",status:"EMA5_HISTORY_INSUFFICIENT",reason:`ต้องมีแท่ง M1 อย่างน้อย 3 แท่ง (แท่งปิดแล้ว 2 แท่งและแท่งปัจจุบัน) เพื่อเริ่มวิเคราะห์ (มี ${series.length}/3)`,calibratedCandles:series.length,ema5:null,emaWarmup:true,source:"APK_CAPTURED_PRICE_OHLC"};
  const closes=series.map(c=>Number(c.close));
  const previousClose=closes.at(-2);
  closes[closes.length-1]=Number(price);
  const emaWarmup=closes.length<5;
  const ema5=emaWarmup?calculateWarmupEma(closes,5):calculateEma(closes,5);
  if(!finite(ema5))
    return {signal:"WAIT",status:"EMA5_CALCULATION_FAILED",reason:"คำนวณ EMA5 ไม่สำเร็จ",calibratedCandles:series.length,ema5:null,source:"APK_CAPTURED_PRICE_OHLC"};
  const currentPrice=Number(price);
  const distance=currentPrice-ema5;
  const open=finite(currentCandleOpen)?Number(currentCandleOpen):Number(series.at(-1).open);
  const momentum=currentPrice-previousClose;
  const candleMove=currentPrice-open;
  const tickSize=10**(-Math.max(1,Math.min(10,Math.round(Number(series.at(-1).pricePrecision)||5))));
  const emaDirection=distance>0?"CALL":distance<0?"PUT":"WAIT";
  const momentumDirection=Math.abs(momentum)>=tickSize?(momentum>0?"CALL":"PUT"):"WAIT";
  const candleDirection=Math.abs(candleMove)>=tickSize?(candleMove>0?"CALL":"PUT"):"WAIT";
  const confirmations=[momentumDirection,candleDirection].filter(x=>x===emaDirection).length;
  const opposing=[momentumDirection,candleDirection].filter(x=>x!=="WAIT"&&x!==emaDirection).length;
  const signal=emaDirection!=="WAIT"&&confirmations>=1&&opposing===0?emaDirection:"WAIT";
  const setup=signal==="CALL"?"EMA5_BULLISH_WITH_PRICE_CONFIRMATION"
    :signal==="PUT"?"EMA5_BEARISH_WITH_PRICE_CONFIRMATION"
    :emaDirection==="WAIT"?"PRICE_ON_EMA5"
    :opposing?"PRICE_CONFIRMATION_CONFLICT":"PRICE_MOMENTUM_NOT_CONFIRMED";
  const reason=signal==="CALL"?"ราคา APK อยู่เหนือ EMA5 และแรงราคา M1 ยืนยันทิศทางขึ้น · CALL แท่งถัดไป"
    :signal==="PUT"?"ราคา APK อยู่ต่ำกว่า EMA5 และแรงราคา M1 ยืนยันทิศทางลง · PUT แท่งถัดไป"
    :setup==="PRICE_ON_EMA5"?"ราคาปัจจุบันอยู่บน EMA5 พอดี · WAIT"
    :setup==="PRICE_CONFIRMATION_CONFLICT"?"ราคาเทียบ EMA5 กับแรงราคาในแท่ง M1 ยังขัดแย้งกัน · WAIT"
    :"ราคาอยู่คนละฝั่ง EMA5 แต่แรงราคา M1 ยังไม่ยืนยัน · WAIT";
  return {
    signal,status:signal==="WAIT"?setup:"NEXT_CANDLE_PREDICTED",
    target:"NEXT_M1_CANDLE",setup,reason,calibratedCandles:series.length,
    ema5:Number(ema5.toFixed(10)),emaWarmup,emaSamples:closes.length,emaRequiredSamples:5,
    price:currentPrice,
    distanceFromEma5:Number(distance.toFixed(10)),
    previousClose:Number(previousClose),currentCandleOpen:Number(open),
    momentum:Number(momentum.toFixed(10)),candleMove:Number(candleMove.toFixed(10)),
    confirmations,opposingConfirmations:opposing,
    evidence:{priceAboveEma5:distance>0,priceBelowEma5:distance<0,
      momentumDirection,candleDirection},
    calibration:"APK_PRICE_DERIVED_M1_EMA5_MOMENTUM_CONFIRMATION",source:"APK_CAPTURED_PRICE_OHLC"
  };
}

export function evaluateOpenBias({open,price,precision=5}) {
  if (!finite(open)||!finite(price)||Number(open)<=0||Number(price)<=0)
    return {direction:"WAIT",delta:null,tickSize:null};
  const digits=Math.max(1,Math.min(10,Math.round(Number(precision)||5)));
  const tickSize=10**(-digits);
  const delta=Number(price)-Number(open);
  const direction=Math.abs(delta)<tickSize?"WAIT":delta>0?"CALL":"PUT";
  return {direction,delta,tickSize};
}


/**
 * Interprets only candle geometry detected inside the user-selected APK chart ROI.
 * The rightmost bar is deliberately labelled unconfirmed: a still image alone cannot
 * prove whether the broker has closed that candle or is still drawing it.
 */
/**
 * Analyze candle geometry strictly inside the user's yellow-box ROI.
 * Coordinates are APK screenshot pixels; the yellow rectangle is a boundary only,
 * never candle evidence. A small number of detected candles is usable immediately.
 */
export function predictFromVisualCandles({ candles, region, lookback = 10, price = null }) {
  const bounds = region && ["left", "top", "right", "bottom"].every(k => finite(region[k]))
    ? { left:Number(region.left), top:Number(region.top), right:Number(region.right), bottom:Number(region.bottom) }
    : null;
  // A valid ROI is mandatory: never silently analyze the full chart when the yellow box is missing.
  const inputCandles = Array.isArray(candles) ? candles : [];
  if (!bounds || bounds.right <= bounds.left || bounds.bottom <= bounds.top) return {
    signal:"WAIT", status:"ROI_BOUNDS_MISSING",
    reason:"ยังไม่ได้รับกรอบสี่เหลี่ยมสีเหลืองที่ถูกต้องจาก APK จึงไม่วิเคราะห์แท่งนอกกรอบ",
    inputCandles:inputCandles.length, rawDetectedCandles:inputCandles.length, detectedCandles:0, analyzedCandles:0,
    roi:null, source:"APK_YELLOW_BOX_CANDLE_PIXELS", latestCandleState:"UNCONFIRMED"
  };
  // Analyze every detected candle inside the ROI. Do not truncate to the APK lookback setting.
  const insideRoi = inputCandles.filter(c => {
    if (!c || !["GREEN", "RED"].includes(String(c.color).toUpperCase()) ||
      !["x", "openY", "closeY", "highY", "lowY"].every(k => finite(c[k]))) return false;
    const x=Number(c.x), open=Number(c.openY), close=Number(c.closeY), high=Number(c.highY), low=Number(c.lowY);
    if (!(high <= Math.min(open,close) && low >= Math.max(open,close) && high <= low)) return false;
    // The candle's center and its complete wick/body must fit inside the ROI.
    const xLeft=finite(c.xLeft)?Number(c.xLeft):x;
    const xRight=finite(c.xRight)?Number(c.xRight):x;
    // Explicit APK pixel-width metadata distinguishes a candle body from 1-2px color noise.
    // Older payloads with only a candle center have no measurable width; preserve compatibility.
    const hasExplicitWidth=finite(c.pixelWidth)||(finite(c.xLeft)&&finite(c.xRight));
    const pixelWidth=finite(c.pixelWidth)?Number(c.pixelWidth):(hasExplicitWidth?xRight-xLeft+1:3);
    if (pixelWidth < 3) return false;
    // Both body and complete wick must be fully contained by the yellow ROI.
    if (bounds && !(xLeft >= bounds.left && xRight <= bounds.right &&
      high >= bounds.top && low <= bounds.bottom &&
      high <= bounds.bottom && low >= bounds.top)) return false;
    return true;
  }).sort((a,b)=>Number(a.x)-Number(b.x));

  // Reject obvious segmentation artifacts (merged columns / full-height colored UI lines)
  // using robust medians so thresholds adapt to chart zoom and candle size.
  const median = values => {
    const sorted=[...values].sort((a,b)=>a-b);
    if(!sorted.length)return 0;
    const middle=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
  };
  const widths=insideRoi.map(c=>finite(c.pixelWidth)?Number(c.pixelWidth):
    finite(c.xLeft)&&finite(c.xRight)?Number(c.xRight)-Number(c.xLeft)+1:3);
  const heights=insideRoi.map(c=>finite(c.bodyHeight)?Math.max(1,Number(c.bodyHeight)):
    Math.max(1,Math.abs(Number(c.closeY)-Number(c.openY))));
  const typicalWidth=median(widths), typicalHeight=median(heights);
  const maxPlausibleWidth=Math.max(typicalWidth*2.5,typicalWidth+8);
  const maxPlausibleHeight=Math.max(typicalHeight*4.5,typicalHeight+24);
  const valid=insideRoi.filter(c=>{
    const width=finite(c.pixelWidth)?Number(c.pixelWidth):
      finite(c.xLeft)&&finite(c.xRight)?Number(c.xRight)-Number(c.xLeft)+1:3;
    const height=finite(c.bodyHeight)?Math.max(1,Number(c.bodyHeight)):
      Math.max(1,Math.abs(Number(c.closeY)-Number(c.openY)));
    // Keep these candidates in the ROI count, but do not analyze tiny UI marks.
    return width<=maxPlausibleWidth&&height>=3&&height<=maxPlausibleHeight;
  });

  if (!valid.length) return {
    signal:"WAIT", status:insideRoi.length?"ROI_CANDLES_FILTERED":"ROI_NO_CANDLES",
    reason: insideRoi.length ? "พบสีคล้ายแท่งเทียนในกรอบ แต่ถูกคัดออกว่าเป็นสัญญาณรบกวน" :
      "ยังตรวจไม่พบแท่งเทียนที่อยู่ภายในกรอบสีเหลือง",
    rawDetectedCandles:inputCandles.length, roiCandleCount:insideRoi.length,
    detectedCandles:0, analyzedCandles:0, filteredCandles:insideRoi.length,
    roi:bounds, source:"APK_YELLOW_BOX_CANDLE_PIXELS", latestCandleState:"UNCONFIRMED"
  };

  const stats=valid.map(c=>{
    const open=Number(c.openY), close=Number(c.closeY), high=Number(c.highY), low=Number(c.lowY);
    const body=Math.abs(close-open), range=Math.max(1,low-high);
    const upperWick=Math.max(0,Math.min(open,close)-high);
    const lowerWick=Math.max(0,low-Math.max(open,close));
    const direction=String(c.color).toUpperCase()==="GREEN"?1:-1;
    return {direction,body,range,upperWick,lowerWick,
      bodyRatio:body/range,upperRatio:upperWick/range,lowerRatio:lowerWick/range};
  });
  const up=stats.filter(c=>c.direction>0).length, down=stats.length-up;
  const latest=stats.at(-1);
  const upperReject=latest.upperRatio>=0.32 && latest.upperWick>=latest.lowerWick*1.15;
  const lowerReject=latest.lowerRatio>=0.32 && latest.lowerWick>=latest.upperWick*1.15;
  const bullishPressure=stats.reduce((s,c)=>s+c.direction*(c.body/Math.max(1,c.range)),0);
  const pressureRatio=bullishPressure/stats.length;
  let signal="WAIT", setup="MIXED_CANDLE_PRESSURE";
  // A single wick must never reverse the direction of the broader in-ROI candle pressure.
  // Require the latest candle and aggregate body pressure to agree before issuing a signal.
  const bullishConfirmed=pressureRatio>=0.18 && latest.direction>0;
  const bearishConfirmed=pressureRatio<=-0.18 && latest.direction<0;
  if (latest.bodyRatio<0.08 && !upperReject && !lowerReject) setup="LATEST_CANDLE_INDECISION";
  else if (upperReject && bullishConfirmed) setup="DIRECTION_CONFLICT_WAIT";
  else if (lowerReject && bearishConfirmed) setup="DIRECTION_CONFLICT_WAIT";
  else if (bullishConfirmed) { signal="CALL"; setup=lowerReject?"LOWER_WICK_CONFIRMED_CALL":"BULLISH_BODY_PRESSURE"; }
  else if (bearishConfirmed) { signal="PUT"; setup=upperReject?"UPPER_WICK_CONFIRMED_PUT":"BEARISH_BODY_PRESSURE"; }
  else if ((upperReject && pressureRatio>0) || (lowerReject && pressureRatio<0)) setup="DIRECTION_CONFLICT_WAIT";

  const totalRange=stats.reduce((s,c)=>s+c.range,0);
  const upperWickTotal=stats.reduce((s,c)=>s+c.upperWick,0);
  const lowerWickTotal=stats.reduce((s,c)=>s+c.lowerWick,0);
  return {
    signal, status:signal==="WAIT"?"ROI_PATTERN_WAIT":"ROI_NEXT_CANDLE_PREDICTED",
    target:"NEXT_CANDLE", setup,
    reason:signal==="CALL"?(setup.includes("WICK")?"พบไส้ล่างเด่น แสดงแรงปฏิเสธราคาต่ำ":"แรงแท่งเขียวภายในกรอบเด่นกว่า")
      :signal==="PUT"?(setup.includes("WICK")?"พบไส้บนเด่น แสดงแรงปฏิเสธราคาสูง":"แรงแท่งแดงภายในกรอบเด่นกว่า")
      :"ข้อมูลในกรอบยังไม่ชี้ทิศทางชัดเจน",
    inputCandles:inputCandles.length, rawDetectedCandles:inputCandles.length,
    roiCandleCount:insideRoi.length, detectedCandles:valid.length, analyzedCandles:valid.length,
    filteredCandles:insideRoi.length-valid.length,
    bullishCandles:up, bearishCandles:down,
    pressureRatio:Number(pressureRatio.toFixed(4)),
    wickAnalysis:{upperTotal:upperWickTotal,lowerTotal:lowerWickTotal,
      upperShare:Number((upperWickTotal/Math.max(1,totalRange)).toFixed(4)),
      lowerShare:Number((lowerWickTotal/Math.max(1,totalRange)).toFixed(4))},
    roi:bounds, coveredPrice:finite(price)?Number(price):null,
    latestCandleState:"UNCONFIRMED",
    latestCandleNote:"แท่งขวาสุดอาจยังไม่ปิด จึงใช้เป็นข้อมูลสดสำหรับคาดการณ์แท่งถัดไป",
    source:"APK_YELLOW_BOX_CANDLE_PIXELS"
  };
}

/** BB Pure Scalper 20,2 using APK-derived M1 OHLC only. */
export function calculateBollingerBands(values, period = 20, deviation = 2) {
  const xs=(Array.isArray(values)?values:[]).filter(finite).map(Number);
  if(!Number.isInteger(period)||period<2||xs.length<period||!finite(deviation)||Number(deviation)<=0)return null;
  const window=xs.slice(-period);
  const middle=window.reduce((a,b)=>a+b,0)/period;
  const variance=window.reduce((sum,x)=>sum+(x-middle)**2,0)/period;
  const sd=Math.sqrt(variance);
  return {period,deviation:Number(deviation),middle,upper:middle+sd*Number(deviation),lower:middle-sd*Number(deviation),bandwidth:middle!==0?(4*sd)/Math.abs(middle):null};
}

export function analyzeBbPureScalper({candles, price}) {
  const valid=(Array.isArray(candles)?candles:[]).filter(c=>
    c&&[c.open,c.high,c.low,c.close].every(finite)&&
    Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
    Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)
  ).slice(-100);
  const closes=valid.map(c=>Number(c.close));
  const bands=calculateBollingerBands(closes,20,2);
  if(!bands||!finite(price)||Number(price)<=0) return {
    signal:"WAIT",status:"BB_HISTORY_INSUFFICIENT",trend:"UNKNOWN",
    reason:"BB Pure Scalper ต้องมีแท่ง M1 จาก APK อย่างน้อย 20 แท่งและราคาล่าสุดที่อ่านได้",
    candleCount:valid.length,bollinger:null,support:null,resistance:null,source:"APK_CAPTURED_PRICE_OHLC"
  };
  const current=Number(price), last=valid.at(-1), previous=valid.at(-2);
  const range=valid.slice(-20);
  const support=Math.min(...range.map(c=>Number(c.low)));
  const resistance=Math.max(...range.map(c=>Number(c.high)));
  const trendBase=closes[0], trendDelta=closes.at(-1)-trendBase;
  const trend=trendDelta>0?"UP":trendDelta<0?"DOWN":"SIDEWAYS";
  const touchTolerance=Math.max((bands.upper-bands.lower)*0.08,Math.abs(current)*1e-7);
  const nearLower=current<=bands.lower+touchTolerance;
  const nearUpper=current>=bands.upper-touchTolerance;
  const bullish=Number(last.close)>Number(last.open);
  const bearish=Number(last.close)<Number(last.open);
  const lowerReject=(Number(last.close)-Number(last.low))>=(Number(last.high)-Number(last.low))*0.60;
  const upperReject=(Number(last.high)-Number(last.close))>=(Number(last.high)-Number(last.low))*0.60;
  const nearSupport=current<=support+touchTolerance;
  const nearResistance=current>=resistance-touchTolerance;
  let signal="WAIT", setup="NO_CONFIRMED_SETUP";
  if((nearLower||nearSupport)&&bullish&&lowerReject){signal="CALL";setup=nearSupport?"SUPPORT_REJECTION_CALL":"BB_LOWER_REENTRY_CALL";}
  else if((nearUpper||nearResistance)&&bearish&&upperReject){signal="PUT";setup=nearResistance?"RESISTANCE_REJECTION_PUT":"BB_UPPER_REJECTION_PUT";}
  else if(trend==="UP"&&current>bands.middle&&bullish&&current<bands.upper){signal="CALL";setup="UPTREND_BB_MIDLINE_CONTINUATION";}
  else if(trend==="DOWN"&&current<bands.middle&&bearish&&current>bands.lower){signal="PUT";setup="DOWNTREND_BB_MIDLINE_CONTINUATION";}
  return {
    signal,status:signal==="WAIT"?"BB_NO_ENTRY":"BB_NEXT_CANDLE_SIGNAL",target:"NEXT_M1_CANDLE",
    setup,trend,candleCount:valid.length,
    bollinger:Object.fromEntries(Object.entries(bands).map(([k,v])=>[k,finite(v)?Number(v.toFixed(10)):v])),
    support:Number(support.toFixed(10)),resistance:Number(resistance.toFixed(10)),
    nearSupport,nearResistance,nearLowerBand:nearLower,nearUpperBand:nearUpper,
    reason:signal==="CALL"?"พบเงื่อนไข CALL จาก BB/แนวรับและแท่งยืนยัน"
      :signal==="PUT"?"พบเงื่อนไข PUT จาก BB/แนวต้านและแท่งยืนยัน"
      :"ยังไม่มีจุดเข้า BB Pure Scalper ที่ยืนยันตรงกัน",
    source:"APK_CAPTURED_PRICE_OHLC"
  };
}


/**
 * Detect a same-minute impulse, retracement, and confirmed turn using APK price ticks only.
 * The caller must provide samples from one M1 cycle, in chronological order.
 */
export function analyzeIntrabarPullback({ priceHistory, price, precision = 5 }) {
  const digits = Math.max(1, Math.min(10, Math.round(Number(precision) || 5)));
  const tick = 10 ** (-digits);
  const samples = (Array.isArray(priceHistory) ? priceHistory : [])
    .map(item => Number(typeof item === "object" && item !== null ? item.price : item))
    .filter(value => Number.isFinite(value) && value > 0);
  if (Number.isFinite(Number(price)) && Number(price) > 0 &&
      (!samples.length || samples.at(-1) !== Number(price))) samples.push(Number(price));
  // Start the momentum fallback with three live APK samples (two observed moves).
  // The stricter multi-point pullback search naturally activates once enough samples exist.
  if (samples.length < 3) return {
    signal: "WAIT", status: "PULLBACK_SAMPLES_INSUFFICIENT",
    reason: "ต้องมีราคา APK ในแท่งปัจจุบันอย่างน้อย 3 จุดก่อนประเมินทิศทาง",
    sampleCount: samples.length, tickSize: tick, source: "APK_CAPTURED_PRICE_ONLY"
  };

  const minMove = tick * 2;
  const last = samples.length - 1;
  let best = null;
  // Search for a pivot that occurred before the final two confirmation ticks.
  for (let pivot = 2; pivot <= last - 3; pivot++) {
    const impulseUp = samples[pivot] - samples[0];
    const impulseDown = samples[0] - samples[pivot];
    const later = samples.slice(pivot + 1, last);
    if (!later.length) continue;
    const trough = Math.min(...later);
    const peak = Math.max(...later);
    const finalA = samples[last - 1] - samples[last - 2];
    const finalB = samples[last] - samples[last - 1];

    if (impulseUp >= minMove) {
      const retracement = samples[pivot] - trough;
      const turnedUp = samples[last] - trough >= tick && finalA > 0 && finalB > 0;
      if (retracement >= minMove && turnedUp) {
        const candidate = { signal: "CALL", pivotPrice: samples[pivot], pullbackExtreme: trough,
          impulse: impulseUp, retracement, reversal: samples[last] - trough, pivotIndex: pivot };
        if (!best || candidate.retracement > best.retracement) best = candidate;
      }
    }
    if (impulseDown >= minMove) {
      const retracement = peak - samples[pivot];
      const turnedDown = peak - samples[last] >= tick && finalA < 0 && finalB < 0;
      if (retracement >= minMove && turnedDown) {
        const candidate = { signal: "PUT", pivotPrice: samples[pivot], pullbackExtreme: peak,
          impulse: impulseDown, retracement, reversal: peak - samples[last], pivotIndex: pivot };
        if (!best || candidate.retracement > best.retracement) best = candidate;
      }
    }
  }
  if (!best) {
    // Practical fallback: when a clean pullback pattern is absent, use short-term
    // APK price momentum so the system is not silent throughout the entry window.
    const lookbackStart = Math.max(0, last - 3);
    const momentum = samples[last] - samples[lookbackStart];
    const d1 = samples[last - 1] - samples[last - 2];
    const d2 = samples[last] - samples[last - 1];
    const aligned = momentum > 0 ? (d1 > 0 || d2 > 0) : (d1 < 0 || d2 < 0);
    if (Math.abs(momentum) >= minMove && aligned) {
      const signal = momentum > 0 ? "CALL" : "PUT";
      return {
        signal, status: "MOMENTUM_FALLBACK_SIGNAL", target: "NEXT_M1_CANDLE",
        reason: signal === "CALL"
          ? "ไม่พบจังหวะย่อชัดเจน ใช้โมเมนตัมราคาจาก APK ระยะสั้น · CALL"
          : "ไม่พบจังหวะย่อชัดเจน ใช้โมเมนตัมราคาจาก APK ระยะสั้น · PUT",
        momentum, sampleCount: samples.length, tickSize: tick,
        source: "APK_CAPTURED_PRICE_ONLY"
      };
    }
    return {
      signal: "WAIT", status: "PULLBACK_NOT_CONFIRMED",
      reason: "ราคา APK ยังไม่มีทิศทางชัดพอสำหรับสัญญาณ",
      sampleCount: samples.length, tickSize: tick, source: "APK_CAPTURED_PRICE_ONLY"
    };
  }
  return {
    ...best, status: "INTRABAR_PULLBACK_CONFIRMED",
    target: "NEXT_M1_CANDLE",
    reason: best.signal === "CALL"
      ? "ราคาขึ้นก่อนย่อลง และราคาล่าสุดกลับขึ้นต่อเนื่อง 2 จุด · CALL"
      : "ราคาลงก่อนดีดขึ้น และราคาล่าสุดกลับลงต่อเนื่อง 2 จุด · PUT",
    sampleCount: samples.length, tickSize: tick, source: "APK_CAPTURED_PRICE_ONLY"
  };
}

 
/** The manual-entry window is inclusive from second 0 through second 25. */
/** True only while the current M1 candle is in its final 10 seconds (1..10).
 * A value of 0 or 60 means the boundary has passed / a new candle has started.
 */
export function isWithinM1PreEntryWindow(secondsToNextCandle, windowSeconds = 10) {
  return finite(secondsToNextCandle) && finite(windowSeconds) &&
    Number(windowSeconds) > 0 &&
    Number(secondsToNextCandle) >= 1 &&
    Number(secondsToNextCandle) <= Number(windowSeconds);
}

/** True during the first 25,000 milliseconds of the current M1 candle. */
export function isWithinM1SignalWindow(elapsedMs) {
  return finite(elapsedMs) && Number(elapsedMs) >= 0 && Number(elapsedMs) <= 25_000;
}

/** Legacy manual-entry helper retained for existing strategy callers/tests. */
export function isWithinM1EarlyEntryWindow(elapsedSeconds) {
  return finite(elapsedSeconds) && Number(elapsedSeconds) >= 0 && Number(elapsedSeconds) <= 25;
}

/** Multi-indicator M1 decision engine. Every input is derived from APK V1 price ticks. */
export function evaluateM1TickDirection({ open, ticks, candles = [], precision = 5 }) {
  const series=(Array.isArray(ticks)?ticks:[]).filter(value=>finite(value)&&Number(value)>0).map(Number);
  const valid=(Array.isArray(candles)?candles:[]).filter(c=>
    c&&[c.open,c.high,c.low,c.close].every(finite)&&
    Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
    Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&Number(c.high)>=Number(c.low)
  ).slice(-100);
  const digits=Math.max(1,Math.min(10,Math.round(Number(precision)||5)));
  const tickSize=10**(-digits);
  const empty={color:"OFF",order:"WAIT",label:"รอข้อมูล",scoreCall:0,scorePut:0,availableIndicators:0,
    status:"PRICE_HISTORY_INSUFFICIENT",guarded:false,guardCode:"INSUFFICIENT_HISTORY"};
  // Start from the current APK tick stream; do not require three full M1 candles
  // after a server restart. A minimum of eight live ticks gives seven observed moves.
  if(!finite(open)||Number(open)<=0||series.length<3||valid.length<1||(valid.length<3&&series.length<8))
    return {...empty,reason:"กำลังสะสม Tick สดจาก APK V1 อย่างน้อย 8 จุด หรือประวัติแท่ง M1 ให้เพียงพอ",sampleCount:series.length,
      candleCount:valid.length,requiredTicks:8};
  const price=series.at(-1),openPrice=Number(open);
  // Prefer completed APK-derived M1 closes when available; during startup, warm up
  // from recent APK numeric ticks so the analyzer does not wait for three full candles.
  const closes=(valid.length>=3?valid.map(c=>Number(c.close)):series).slice(-60);
  closes[closes.length-1]=price;
  const ema5=calculateWarmupEma(closes,5),ema13=calculateWarmupEma(closes,13);
  const emaDirection=ema5>ema13&&price>=ema5?"CALL":ema5<ema13&&price<=ema5?"PUT":"WAIT";
  const macdValues=[];
  for(let i=0;i<closes.length;i++){const slice=closes.slice(0,i+1);if(slice.length>=2)macdValues.push(calculateWarmupEma(slice,5)-calculateWarmupEma(slice,13));}
  const macdSignal=calculateWarmupEma(macdValues,4),macdLine=macdValues.at(-1);
  const macdDirection=finite(macdLine)&&finite(macdSignal)?macdLine>macdSignal?"CALL":macdLine<macdSignal?"PUT":"WAIT":"WAIT";
  const changes=closes.slice(-8).slice(1).map((v,i)=>v-closes.slice(-8)[i]);
  const gains=changes.filter(v=>v>0).reduce((a,b)=>a+b,0),losses=changes.filter(v=>v<0).reduce((a,b)=>a-b,0);
  const rsi=changes.length>=7?(losses===0?100:gains===0?0:100-(100/(1+gains/losses))):null;
  const rsiDirection=finite(rsi)?rsi>=52?"CALL":rsi<=48?"PUT":"WAIT":"WAIT";
  const bands=calculateBollingerBands(closes,20,2);
  const bbDirection=bands?price>bands.middle?"CALL":price<bands.middle?"PUT":"WAIT":"WAIT";
  const recent=series.slice(-5),momentum=recent.at(-1)-recent[0];
  const positiveSteps=recent.slice(1).filter((v,i)=>v>recent[i]).length;
  const negativeSteps=recent.slice(1).filter((v,i)=>v<recent[i]).length;
  const momentumDirection=Math.abs(momentum)>=tickSize*2&&positiveSteps>=2?"CALL"
    :Math.abs(momentum)>=tickSize*2&&negativeSteps>=2?"PUT":"WAIT";
  const votes=[emaDirection,macdDirection,rsiDirection,bbDirection,momentumDirection].filter(v=>v!=="WAIT");
  const scoreCall=votes.filter(v=>v==="CALL").length,scorePut=votes.filter(v=>v==="PUT").length;
  const availableIndicators=votes.length,requiredScore=Math.max(2,Math.ceil(availableIndicators*0.50));
  const candidate=availableIndicators>=2&&scoreCall>=requiredScore&&scoreCall>scorePut?"CALL"
    :availableIndicators>=2&&scorePut>=requiredScore&&scorePut>scoreCall?"PUT":"WAIT";
  const indicators={ema5:Number(ema5.toFixed(digits)),ema13:Number(ema13.toFixed(digits)),emaDirection,
    macdLine:finite(macdLine)?Number(macdLine.toFixed(digits+2)):null,
    macdSignal:finite(macdSignal)?Number(macdSignal.toFixed(digits+2)):null,macdDirection,
    rsi7:finite(rsi)?Number(rsi.toFixed(2)):null,rsiDirection,
    bollinger:bands?{upper:Number(bands.upper.toFixed(digits)),middle:Number(bands.middle.toFixed(digits)),lower:Number(bands.lower.toFixed(digits))}:null,
    bollingerDirection:bbDirection,momentum:Number(momentum.toFixed(digits)),momentumDirection};
  const last5=series.slice(-5),last4=series.slice(-4),last3=series.slice(-3);
  const upSteps=last5.slice(1).filter((v,i)=>v>last5[i]).length;
  const downSteps=last5.slice(1).filter((v,i)=>v<last5[i]).length;
  const avg3=last3.reduce((a,b)=>a+b,0)/Math.max(1,last3.length);
  const candle=valid.at(-1),high=Number(candle.high),low=Number(candle.low);
  let guardCode=null,guardReason=null;
  const openBand=Math.abs(price-openPrice)<=tickSize*2;
  const signed=last5.slice(1).map((v,i)=>Math.sign(v-last5[i])).filter(Boolean);
  const flips=signed.slice(1).filter((v,i)=>v!==signed[i]).length;
  if(candidate!=="WAIT"&&openBand&&flips>=2){
    guardCode="NEAR_OPEN_CHOP";guardReason="ราคาแกว่งสลับบวก/ลบใกล้ราคาเปิดแท่ง — รอให้แยกจากโซน Open และเลือกทางชัดเจน";
  }
  if(!guardCode&&candidate==="CALL"){
    const pullback=Math.max(0,high-price);
    const sellPressure=last4.length>=3&&last4.slice(1).filter((v,i)=>v<last4[i]).length>=2;
    const lastTwoFalling=last4.length>=3&&last4.at(-1)<last4.at(-2)&&last4.at(-2)<=last4.at(-3);
    if(pullback>=tickSize*2&&(sellPressure||lastTwoFalling)){
      guardCode="CALL_PULLBACK_FROM_HIGH";guardReason="พบแรงย่อลงจาก High/แรงขายใน Tick ท้ายแท่ง — รอราคาฟื้นและยืนเหนือแนวบวกก่อน";
    }else if(price<openPrice-tickSize){
      guardCode="CALL_BELOW_OPEN";guardReason="ราคา CALL ยังต่ำกว่าราคาเปิดแท่งอย่างมีนัยสำคัญ — รอให้กลับมายืนเหนือ Open";
    }else if(price<avg3-tickSize||last5.length>=3&&last5.at(-1)<last5.at(-2)-tickSize){
      guardCode="CALL_TICK_REVERSAL";guardReason="Tick ล่าสุดสวนแรงขึ้น — รอแรงซื้อยืนยันต่อเนื่อง";
    }
  }else if(!guardCode&&candidate==="PUT"){
    const bounce=Math.max(0,price-low);
    const buyPressure=last4.length>=3&&last4.slice(1).filter((v,i)=>v>last4[i]).length>=2;
    const lastTwoRising=last4.length>=3&&last4.at(-1)>last4.at(-2)&&last4.at(-2)>=last4.at(-3);
    if(bounce>=tickSize*2&&(buyPressure||lastTwoRising)){
      guardCode="PUT_BOUNCE_FROM_LOW";guardReason="พบแรงดีดขึ้นจาก Low/แรงซื้อใน Tick ท้ายแท่ง — รอราคากลับลงและยืนฝั่งลบก่อน";
    }else if(price>openPrice+tickSize){
      guardCode="PUT_ABOVE_OPEN";guardReason="ราคา PUT ยังสูงกว่าราคาเปิดแท่งอย่างมีนัยสำคัญ — รอให้กลับมายืนใต้ Open";
    }else if(price>avg3+tickSize||last5.length>=3&&last5.at(-1)>last5.at(-2)+tickSize){
      guardCode="PUT_TICK_REVERSAL";guardReason="Tick ล่าสุดสวนแรงลง — รอแรงขายยืนยันต่อเนื่อง";
    }
  }
  if(!guardCode&&candidate==="CALL"&&(price<=openPrice||upSteps<2||series.at(-1)<series.at(-2))){
    guardCode="CALL_TICK_CONFIRMATION";guardReason="Tick ล่าสุดยังยืนยันแรงขึ้นไม่พอเมื่อเทียบกับ Open/ค่าเฉลี่ย Tick — รอแรงซื้อยืนยัน";
  }
  if(!guardCode&&candidate==="PUT"&&(price>=openPrice||downSteps<2||series.at(-1)>series.at(-2))){
    guardCode="PUT_TICK_CONFIRMATION";guardReason="Tick ล่าสุดยังยืนยันแรงลงไม่พอเมื่อเทียบกับ Open/ค่าเฉลี่ย Tick — รอแรงขายยืนยัน";
  }
  const order=guardCode? "WAIT":candidate;
  const reason=guardCode?guardReason:order==="CALL"
    ?"คะแนนผ่านและ Tick ยืนเหนือ Open พร้อมแรงซื้อยืนยัน — CALL แท่งถัดไป"
    :order==="PUT"?"คะแนนผ่านและ Tick ยืนใต้ Open พร้อมแรงขายยืนยัน — PUT แท่งถัดไป"
    :"คะแนนยืนยันยังไม่ถึงเกณฑ์หรือสัญญาณหลายตัวขัดแย้งกัน — รอความชัดเจน";
  return {color:order==="CALL"?"GREEN":order==="PUT"?"RED":"OFF",order,
    label:order==="CALL"?"เขียว":order==="PUT"?"แดง":guardCode?"รอความชัดเจน":"รอยืนยัน",
    reason,status:guardCode?"REVERSAL_GUARD_WAIT":order==="WAIT"?"INDICATOR_CONFIRMATION_WAIT":"CONFIRMED_ORDER",
    guarded:Boolean(guardCode),guardCode,guardReason,scoreCall,scorePut,availableIndicators,requiredScore,candidate,
    indicators,guardMetrics:{open:openPrice,high,low,price,averageLast3:Number(avg3.toFixed(digits)),
      upStepsLast5:upSteps,downStepsLast5:downSteps,openDistanceTicks:Number((Math.abs(price-openPrice)/tickSize).toFixed(1)),
      pullbackFromHighTicks:Number(((high-price)/tickSize).toFixed(1)),bounceFromLowTicks:Number(((price-low)/tickSize).toFixed(1)),
      directionFlips:flips},
    source:"APK_V1_PRICE_DERIVED_M1",target:"NEXT_M1_CANDLE",sampleCount:series.length,
    indicatorInput:"APK_V1_LIVE_TICKS",indicatorSampleCount:closes.length};
}
