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

export function calculateEma(values, period=5) {
  const series=(Array.isArray(values)?values:[]).filter(finite).map(Number);
  if(!Number.isInteger(period)||period<1||series.length<period)return null;
  const alpha=2/(period+1);
  let ema=series.slice(0,period).reduce((sum,value)=>sum+value,0)/period;
  for(let i=period;i<series.length;i++)ema=series[i]*alpha+ema*(1-alpha);
  return ema;
}

/** Direct EMA5-only rule: live APK price above EMA5 = CALL; below EMA5 = PUT. */
export function predictNextCandle({candles,price}) {
  if(!finite(price)||Number(price)<=0)
    return {signal:"WAIT",status:"PRICE_UNREADABLE",reason:"ยังไม่ได้รับราคาตัวเลขจาก APK",source:"APK_CAPTURED_PRICE_OHLC"};
  const series=(Array.isArray(candles)?candles:[]).filter(c=>
    c&&[c.open,c.high,c.low,c.close].every(finite)&&
    Number(c.high)>=Math.max(Number(c.open),Number(c.close))&&
    Number(c.low)<=Math.min(Number(c.open),Number(c.close))&&
    Number(c.high)>=Number(c.low)
  ).slice(-100);
  if(series.length<5)
    return {signal:"WAIT",status:"EMA5_HISTORY_INSUFFICIENT",reason:`ต้องมีแท่ง M1 จากราคา APK อย่างน้อย 5 แท่งเพื่อคำนวณ EMA5 (มี ${series.length}/5)`,calibratedCandles:series.length,ema5:null,source:"APK_CAPTURED_PRICE_OHLC"};
  const closes=series.map(c=>Number(c.close));
  closes[closes.length-1]=Number(price);
  const ema5=calculateEma(closes,5);
  if(!finite(ema5))
    return {signal:"WAIT",status:"EMA5_CALCULATION_FAILED",reason:"คำนวณ EMA5 ไม่สำเร็จ",calibratedCandles:series.length,ema5:null,source:"APK_CAPTURED_PRICE_OHLC"};
  const currentPrice=Number(price);
  const distance=currentPrice-ema5;
  const signal=distance>0?"CALL":distance<0?"PUT":"WAIT";
  const setup=signal==="CALL"?"PRICE_ABOVE_EMA5":signal==="PUT"?"PRICE_BELOW_EMA5":"PRICE_ON_EMA5";
  const reason=signal==="CALL"?"ราคาปัจจุบันอยู่เหนือ EMA5 · ส่งสัญญาณ CALL สำหรับแท่ง M1 ถัดไป"
    :signal==="PUT"?"ราคาปัจจุบันอยู่ต่ำกว่า EMA5 · ส่งสัญญาณ PUT สำหรับแท่ง M1 ถัดไป"
    :"ราคาปัจจุบันเท่ากับ EMA5 · ยังไม่มีทิศทาง";
  return {
    signal,status:signal==="WAIT"?"PRICE_ON_EMA5":"NEXT_CANDLE_PREDICTED",
    target:"NEXT_M1_CANDLE",setup,reason,calibratedCandles:series.length,
    ema5:Number(ema5.toFixed(10)),price:currentPrice,
    distanceFromEma5:Number(distance.toFixed(10)),
    evidence:{priceAboveEma5:distance>0,priceBelowEma5:distance<0,priceOnEma5:distance===0},
    calibration:"APK_PRICE_DERIVED_M1_OHLC_EMA5_ONLY",source:"APK_CAPTURED_PRICE_OHLC"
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
    const bodyHeight=finite(c.bodyHeight)?Number(c.bodyHeight):Math.abs(close-open);
    // Reject tiny colored UI marks (arrows/labels) while retaining thin doji bodies.
    if (bodyHeight < 3) return false;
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
    return width<=maxPlausibleWidth&&height<=maxPlausibleHeight;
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
