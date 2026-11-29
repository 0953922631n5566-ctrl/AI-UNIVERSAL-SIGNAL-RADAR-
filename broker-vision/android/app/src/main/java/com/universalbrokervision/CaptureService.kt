package com.universalbrokervision
import android.app.*
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.*
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.io.ByteArrayOutputStream
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger

class CaptureService:Service() {
 companion object {
  const val ACTION_START="com.universalbrokervision.START"
  const val EXTRA_RESULT_CODE="resultCode";const val EXTRA_RESULT_DATA="resultData"
  const val EXTRA_ENDPOINT="endpoint";const val EXTRA_TOKEN="token"
  private const val CHANNEL="broker_vision_capture";private const val NOTIFICATION_ID=901
  // Target a sub-second capture cadence; actual throughput is bounded by OCR and device load.
  private const val CAPTURE_INTERVAL_MS=150L
 }
 private var projection:MediaProjection?=null;private var display:VirtualDisplay?=null;private var reader:ImageReader?=null
 private var worker:HandlerThread?=null;private var handler:Handler?=null;private var endpoint="";private var token=""
 private var lastAt=0L;private var lastImageUploadAt=0L;private val busy=AtomicBoolean(false);private val uploading=AtomicBoolean(false)
 private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
 private var priceOverlay:PriceRegionOverlay?=null
 private var captureWidth=0
 private var captureHeight=0
 private var displayListenerRegistered=false
 private var projectionCallback:MediaProjection.Callback?=null
 private val displayListener=object:DisplayManager.DisplayListener{
  override fun onDisplayAdded(displayId:Int){}
  override fun onDisplayRemoved(displayId:Int){}
  override fun onDisplayChanged(displayId:Int){
   if(displayId==android.view.Display.DEFAULT_DISPLAY) handler?.post{refreshCaptureForRotation()}
  }
 }
 override fun onBind(intent:Intent?):IBinder?=null
 override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int {
  if(intent?.action!=ACTION_START){stopSelf();return START_NOT_STICKY}
  // A repeated START must replace the previous capture session, not stack new overlay windows.
  stopCaptureSession()
  endpoint=intent.getStringExtra(EXTRA_ENDPOINT).orEmpty();token=intent.getStringExtra(EXTRA_TOKEN).orEmpty()
  createChannel()
  val note=NotificationCompat.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_menu_camera)
   .setContentTitle("Broker Candle Vision V3").setContentText("กำลังวิเคราะห์เฉพาะกรอบเดียวที่เลือก").setOngoing(true).build()
  if(Build.VERSION.SDK_INT>=29)startForeground(NOTIFICATION_ID,note,android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
  else startForeground(NOTIFICATION_ID,note)
  val code=intent.getIntExtra(EXTRA_RESULT_CODE,0)
  val data=if(Build.VERSION.SDK_INT>=33)intent.getParcelableExtra(EXTRA_RESULT_DATA,Intent::class.java) else @Suppress("DEPRECATION") (intent.getParcelableExtra(EXTRA_RESULT_DATA) as? Intent)
  if(data==null){stopSelf();return START_NOT_STICKY}
  val manager=getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
  projection=manager.getMediaProjection(code,data);startCapture();return START_NOT_STICKY
 }
 private fun createChannel(){if(Build.VERSION.SDK_INT>=26)getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(CHANNEL,"Broker Vision Capture",NotificationManager.IMPORTANCE_LOW))}
 private fun startCapture(){
  val metrics=readDisplayMetrics()
  priceOverlay=PriceRegionOverlay(this).also{it.show(metrics.widthPixels,metrics.heightPixels)}
  worker=HandlerThread("vision-frame-reader").also{it.start()};handler=Handler(worker!!.looper)
  // Android 14+ requires a callback to be registered BEFORE createVirtualDisplay().
  projectionCallback=object:MediaProjection.Callback(){override fun onStop(){stopSelf()}}
  projectionCallback?.let{projection?.registerCallback(it,handler)}
  createCaptureReaderAndDisplay(metrics)
  val dm=getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
  dm.registerDisplayListener(displayListener,handler)
  displayListenerRegistered=true
 }

 private fun readDisplayMetrics():DisplayMetrics{
  val metrics=DisplayMetrics()
  @Suppress("DEPRECATION")
  (getSystemService(WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(metrics)
  return metrics
 }

 private fun createCaptureReaderAndDisplay(metrics:DisplayMetrics){
  captureWidth=metrics.widthPixels
  captureHeight=metrics.heightPixels
  reader=ImageReader.newInstance(captureWidth,captureHeight,PixelFormat.RGBA_8888,3)
  reader?.setOnImageAvailableListener({src->
   val image=src.acquireLatestImage()?:return@setOnImageAvailableListener
   val capturedAt=System.currentTimeMillis()
   if(capturedAt-lastAt<CAPTURE_INTERVAL_MS||!busy.compareAndSet(false,true)){image.close();return@setOnImageAvailableListener}
   lastAt=capturedAt;process(image,capturedAt)
  },handler)
  display=projection?.createVirtualDisplay("BrokerVisionDisplay",captureWidth,captureHeight,metrics.densityDpi,
   DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader?.surface,null,handler)
 }

 /** MediaProjection keeps its original dimensions after rotation; rebuild it to match landscape. */
 private fun refreshCaptureForRotation(){
  if(projection==null||worker==null)return
  val metrics=readDisplayMetrics()
  if(metrics.widthPixels==captureWidth&&metrics.heightPixels==captureHeight)return
  priceOverlay?.updateDisplaySize(metrics.widthPixels,metrics.heightPixels)
  try{reader?.close()}catch(_:Exception){}
  reader=null
  captureWidth=metrics.widthPixels
  captureHeight=metrics.heightPixels
  reader=ImageReader.newInstance(captureWidth,captureHeight,PixelFormat.RGBA_8888,3)
  reader?.setOnImageAvailableListener({src->
   val image=src.acquireLatestImage()?:return@setOnImageAvailableListener
   val capturedAt=System.currentTimeMillis()
   if(capturedAt-lastAt<CAPTURE_INTERVAL_MS||!busy.compareAndSet(false,true)){image.close();return@setOnImageAvailableListener}
   lastAt=capturedAt;process(image,capturedAt)
  },handler)
  // Resize the existing MediaProjection display instead of creating a second one.
  try{
   display?.resize(captureWidth,captureHeight,metrics.densityDpi)
   display?.setSurface(reader?.surface)
  }catch(e:Exception){android.util.Log.e("BrokerVision","Unable to resize capture display",e)}
 }
 private fun process(image:Image,capturedAt:Long){
  var bitmap:Bitmap?=null
  var roiBitmap:Bitmap?=null
  try{
   val full=toBitmap(image);bitmap=full;image.close()
   val region=PriceRegionOverlay.cropRect(this,full.width,full.height)
   val roi=Bitmap.createBitmap(full,region.left,region.top,region.width(),region.height());roiBitmap=roi
   recognizer.process(InputImage.fromBitmap(roi,0)).addOnSuccessListener{result->
    try{
     val lines=result.textBlocks.flatMap{it.lines}.filter{it.boundingBox!=null}
     val ocr=JSONArray()
     lines.forEach{line->
      val box=line.boundingBox!!
      ocr.put(JSONObject().put("text",line.text)
       .put("left",box.left).put("top",box.top)
       .put("right",box.right).put("bottom",box.bottom))
     }

     // OCR is deliberately restricted to the user-positioned ROI. No other screen number is eligible.
     val pricePattern=Regex("""(?<!\d)(\d{1,12})[.,](\d{1,10})(?!\d)""")
     data class PriceHit(val value:Double,val precision:Int,val right:Int,val y:Float)
     val priceCandidates=lines.flatMap{line->
      val box=line.boundingBox?:return@flatMap emptyList()
      val raw=line.text.trim().replace(Regex("""(?<=\d)\s+(?=\d)"""),"")
      pricePattern.findAll(raw).mapNotNull{match->
       val value=(match.groupValues[1]+"."+match.groupValues[2]).toDoubleOrNull()
       val precision=match.groupValues[2].length
       if(value!=null&&value>0) PriceHit(value,precision,box.right,(box.top+box.bottom)/2f)
       else null
      }.toList()
     }
     val selectedPrice=priceCandidates.maxWithOrNull(compareBy<PriceHit>{it.precision}.thenBy{it.right})
     val axisPrices=JSONArray()
     if(selectedPrice!=null) axisPrices.put(JSONObject()
      .put("price",selectedPrice.value).put("y",selectedPrice.y))

     // The candle detector is restricted to the chart portion INSIDE the same user ROI.
     // The right-side price scale remains available to OCR but is excluded from candle-body scanning.
     val candleRegion=android.graphics.Rect(0,0,(roi.width*.82f).toInt().coerceIn(1,roi.width),roi.height)
     val detectedCandles=detectCandles(roi,candleRegion)
     val payload=JSONObject().put("width",roi.width).put("height",roi.height)
      .put("deviceTime",capturedAt).put("symbol","UNKNOWN").put("timeframe","UNKNOWN")
      .put("price",selectedPrice?.value).put("pricePrecision",selectedPrice?.precision?:0)
      .put("axisPrices",axisPrices).put("ocr",ocr).put("candles",detectedCandles)
      .put("detectedCandleCount",detectedCandles.length())
      .put("candleDetectionMode","FULL_RESOLUTION_COLOR_COLUMNS")
      .put("candleLookback",getSharedPreferences("vision",Context.MODE_PRIVATE).getInt("candle_lookback",5))
      .put("candleRegion",JSONObject().put("left",candleRegion.left).put("top",candleRegion.top)
       .put("right",candleRegion.right).put("bottom",candleRegion.bottom))
      .put("roiBoundsOnScreen",JSONObject().put("left",region.left).put("top",region.top)
       .put("right",region.right).put("bottom",region.bottom))
      .put("ocrLatencyMs",(System.currentTimeMillis()-capturedAt).coerceAtLeast(0L))
      .put("priceReadSource","APK_SINGLE_USER_ROI")
      .put("roiVersion",3)
      .put("chart",JSONObject().put("capture","single-user-defined-price-and-candle-roi")
       .put("priceRegion",JSONObject().put("left",0).put("top",0)
        .put("right",roi.width).put("bottom",roi.height)))
     // Send the exact same cropped bitmap used by OCR and candle detection.
     upload(payload,roi)
     roi.recycle();roiBitmap=null
     full.recycle();bitmap=null
    }catch(e:Exception){
     android.util.Log.w("BrokerVision","Price ROI processing failed: ${e.message}")
     try{roi.recycle()}catch(_:Exception){}
     try{full.recycle()}catch(_:Exception){}
     roiBitmap=null;bitmap=null;busy.set(false)
    }
   }.addOnFailureListener{e->
    android.util.Log.w("BrokerVision","Price ROI OCR failed: ${e.message}")
    try{roi.recycle()}catch(_:Exception){}
    try{full.recycle()}catch(_:Exception){}
    roiBitmap=null;bitmap=null;busy.set(false)
   }
  }catch(e:Exception){
   try{image.close()}catch(_:Exception){}
   try{roiBitmap?.recycle()}catch(_:Exception){}
   try{bitmap?.recycle()}catch(_:Exception){}
   busy.set(false)
   android.util.Log.w("BrokerVision","Capture frame processing failed: ${e.message}")
  }
 }
 private fun toBitmap(image:Image):Bitmap {
  val plane=image.planes[0];val buffer:ByteBuffer=plane.buffer;val stride=plane.pixelStride
  val padded=Bitmap.createBitmap(image.width+((plane.rowStride-stride*image.width)/stride),image.height,Bitmap.Config.ARGB_8888)
  padded.copyPixelsFromBuffer(buffer);val cropped=Bitmap.createBitmap(padded,0,0,image.width,image.height);padded.recycle();return cropped
 }
 private fun detectCandles(bitmap:Bitmap,region:android.graphics.Rect):JSONArray {
  val out=JSONArray()
  val top=region.top.coerceIn(0,bitmap.height-1)
  val bottom=region.bottom.coerceIn(top+1,bitmap.height)
  val startX=region.left.coerceIn(0,bitmap.width-1)
  val endX=region.right.coerceIn(startX+1,bitmap.width)
  data class Column(val x:Int,val color:String,val top:Int,val bottom:Int)
  val columns=mutableListOf<Column>()

  // Scan every horizontal pixel. The previous 2px sampling plus the >=3px run
  // and >=2-column group filters discarded narrow/small candle bodies.
  for(x in startX until endX){
   var runColor:String?=null
   var runTop=top
   var runBottom=top
   var runLength=0
   var bestColor:String?=null
   var bestTop=top
   var bestBottom=top
   var bestLength=0
   for(y in top until bottom){
    val pixel=bitmap.getPixel(x,y)
    val red=android.graphics.Color.red(pixel)
    val green=android.graphics.Color.green(pixel)
    val blue=android.graphics.Color.blue(pixel)
    val kind=when{
     green>red*1.20&&green>blue*1.05&&green>65->"GREEN"
     red>green*1.18&&red>blue*1.05&&red>75->"RED"
     else->null
    }
    if(kind!=null&&kind==runColor){
     runLength++;runBottom=y
    }else{
     if(runLength>bestLength){
      bestLength=runLength;bestColor=runColor;bestTop=runTop;bestBottom=runBottom
     }
     runColor=kind;runTop=y;runBottom=y;runLength=if(kind!=null)1 else 0
    }
   }
   if(runLength>bestLength){
    bestLength=runLength;bestColor=runColor;bestTop=runTop;bestBottom=runBottom
   }
   // Two contiguous colored pixels are enough to retain a thin candle body.
   if(bestColor!=null&&bestLength>=2){
    columns.add(Column(x,bestColor!!,bestTop,bestBottom))
   }
  }

  val groups=mutableListOf<MutableList<Column>>()
  // Group adjacent colored columns even when anti-aliasing changes a few pixels
  // between red/green shades. This prevents one candle body from being counted twice.
  val maxGap=2
  columns.forEach{column->
   val last=groups.lastOrNull()
   if(last!=null&&column.x-last.last().x<=maxGap){
    last.add(column)
   }else{
    groups.add(mutableListOf(column))
   }
  }

  // A candle is one contiguous horizontal body cluster. Determine its dominant color,
  // then calculate body and wick only from that color so UI marks cannot become a second candle.
  val minimumBodyWidthPx=3
  val minimumBodyHeightPx=3
  groups.forEach{group->
   val color=group.groupingBy{it.color}.eachCount().maxByOrNull{it.value}?.key ?: return@forEach
   val bodyColumns=group.filter{it.color==color}
   val left=bodyColumns.minOf{it.x}
   val right=bodyColumns.maxOf{it.x}
   if(right-left+1<minimumBodyWidthPx || bodyColumns.size<minimumBodyWidthPx) return@forEach
   val bodyTop=bodyColumns.minOf{it.top}
   val bodyBottom=bodyColumns.maxOf{it.bottom}
   if(bodyBottom-bodyTop+1<minimumBodyHeightPx) return@forEach
   val centerX=(left+right)/2
   var wickTop=bodyTop
   var wickBottom=bodyBottom
   for(x in left..right){
    for(y in top until bottom){
     val pixel=bitmap.getPixel(x,y)
     val red=android.graphics.Color.red(pixel)
     val green=android.graphics.Color.green(pixel)
     val blue=android.graphics.Color.blue(pixel)
     val same=if(color=="GREEN")
      green>red*1.20&&green>blue*1.05&&green>65
     else red>green*1.18&&red>blue*1.05&&red>75
     if(same){wickTop=minOf(wickTop,y);wickBottom=maxOf(wickBottom,y)}
    }
   }
   out.put(JSONObject()
    .put("x",centerX).put("xLeft",left).put("xRight",right)
    .put("pixelWidth",right-left+1).put("columnCount",group.size)
    .put("color",color)
    .put("openY",if(color=="GREEN")bodyBottom else bodyTop)
    .put("closeY",if(color=="GREEN")bodyTop else bodyBottom)
    .put("bodyTopY",bodyTop).put("bodyBottomY",bodyBottom)
    .put("highY",wickTop).put("lowY",wickBottom)
    .put("bodyHeight",bodyBottom-bodyTop))
  }
  android.util.Log.i("BrokerVisionCandles","ROI ${endX-startX}x${bottom-top}: detected ${out.length()} candle candidates")
  return out
 }
 private fun upload(payload:JSONObject,source:Bitmap){
  if(!uploading.compareAndSet(false,true)){busy.set(false);return}
  // The exact same ROI frame feeds both API streams: price/OCR and visual candles.
  // The backend synchronizes these two records using the identical deviceTime.
  val now=System.currentTimeMillis()
  if(now-lastImageUploadAt>=5000L){
   try{
    val scale=minOf(1f,960f/source.width,1200f/source.height)
    val resized=if(scale<1f)Bitmap.createScaledBitmap(source,(source.width*scale).toInt().coerceAtLeast(1),(source.height*scale).toInt().coerceAtLeast(1),true) else source
    val output=ByteArrayOutputStream()
    resized.compress(Bitmap.CompressFormat.JPEG,55,output)
    if(resized!==source)resized.recycle()
    val jpeg=output.toByteArray()
    if(jpeg.isNotEmpty()&&jpeg.size<=3_750_000){
     payload.put("imageMimeType","image/jpeg").put("imageBase64",Base64.encodeToString(jpeg,Base64.NO_WRAP))
     lastImageUploadAt=now
    }
   }catch(e:Exception){android.util.Log.w("BrokerVision","Optional ROI image encoding failed: ${e.message}")}
  }

  val candlePayload=JSONObject()
   .put("captureSource","APK2_CANDLE_ONLY")
   .put("width",payload.optInt("width"))
   .put("height",payload.optInt("height"))
   .put("deviceTime",payload.optLong("deviceTime"))
   .put("sessionId","broker-candle-vision-v3")
   .put("frameId",payload.optLong("deviceTime").toString())
   .put("candles",payload.optJSONArray("candles")?:JSONArray())
   .put("candleRegion",payload.optJSONObject("candleRegion")?:JSONObject())
   .put("roiBoundsOnScreen",payload.optJSONObject("roiBoundsOnScreen")?:JSONObject())

  val requests=listOf(
   "$endpoint/api/vision/frame" to payload.toString(),
   "$endpoint/api/vision/candle-frame" to candlePayload.toString()
  )
  val remaining=AtomicInteger(requests.size)
  requests.forEachIndexed{index,item->
   Thread{
    try{
     postJson(item.first,item.second,if(index==0)"price/OCR" else "visual-candle")
    }finally{
     if(remaining.decrementAndGet()==0){
      uploading.set(false)
      busy.set(false)
     }
    }
   }.start()
  }
 }

 private fun postJson(url:String,json:String,label:String){
  var c:HttpURLConnection?=null
  try{
   val body=json.toByteArray(Charsets.UTF_8)
   c=(URL(url).openConnection() as HttpURLConnection).apply{
    requestMethod="POST";connectTimeout=2500;readTimeout=2500;doOutput=true;useCaches=false
    setRequestProperty("Content-Type","application/json")
    setRequestProperty("Authorization","Bearer $token")
    setFixedLengthStreamingMode(body.size)
   }
   c.outputStream.use{it.write(body)}
   val code=c.responseCode
   val stream=if(code in 200..299)c.inputStream else c.errorStream
   val response=stream?.bufferedReader()?.use{it.readText()}.orEmpty()
   if(code in 200..299)android.util.Log.i("BrokerVision","$label frame accepted HTTP $code: $response")
   else android.util.Log.w("BrokerVision","$label frame rejected HTTP $code: $response")
  }catch(e:Exception){
   android.util.Log.w("BrokerVision","$label upload failed: ${e.message}")
  }finally{c?.disconnect()}
 }
 /** Tear down every object owned by one capture run before starting another run. */
 private fun stopCaptureSession(){
  if(displayListenerRegistered){
   try{(getSystemService(Context.DISPLAY_SERVICE) as DisplayManager).unregisterDisplayListener(displayListener)}catch(_:Exception){}
   displayListenerRegistered=false
  }
  try{projectionCallback?.let{projection?.unregisterCallback(it)}}catch(_:Exception){}
  projectionCallback=null
  try{priceOverlay?.remove()}catch(_:Exception){};priceOverlay=null
  try{display?.release()}catch(_:Exception){};display=null
  try{reader?.setOnImageAvailableListener(null,null)}catch(_:Exception){}
  try{reader?.close()}catch(_:Exception){};reader=null
  try{projection?.stop()}catch(_:Exception){};projection=null
  try{worker?.quitSafely()}catch(_:Exception){}
  worker=null;handler=null
  busy.set(false);uploading.set(false)
 }
 override fun onDestroy(){
  stopCaptureSession()
  try{recognizer.close()}catch(_:Exception){}
  super.onDestroy()
 }
}