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

class CaptureService:Service() {
 companion object {
  const val ACTION_START="com.universalbrokervision.START"
  const val EXTRA_RESULT_CODE="resultCode";const val EXTRA_RESULT_DATA="resultData"
  const val EXTRA_ENDPOINT="endpoint";const val EXTRA_TOKEN="token"
  private const val CHANNEL="broker_vision_capture";private const val NOTIFICATION_ID=901
  // Aggressive event-driven sampling target: up to 5 captures/second.
  // Actual cadence is automatically bounded by OCR/device load; never synthesize missing ticks.
  private const val CAPTURE_INTERVAL_MS=200L
 }
 private var projection:MediaProjection?=null;private var display:VirtualDisplay?=null;private var reader:ImageReader?=null
 private var worker:HandlerThread?=null;private var handler:Handler?=null;private var endpoint="";private var token=""
 private var lastAt=0L;private var lastImageUploadAt=0L
 private val busy=AtomicBoolean(false)
 // Keep OCR independent from network latency: one in-flight upload plus only the newest pending tick.
 private val uploadWorkerRunning=AtomicBoolean(false)
 private val pendingUpload=java.util.concurrent.atomic.AtomicReference<JSONObject?>(null)
 private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
 private var priceOverlay:PriceRegionOverlay?=null
 private var candleOverlay:CandleRegionOverlay?=null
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
   .setContentTitle("Broker Vision AI").setContentText("กำลังอ่านราคาโบรกเกอร์ · โหมด Low Latency").setOngoing(true).build()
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
  candleOverlay=CandleRegionOverlay(this).also{it.show(metrics.widthPixels,metrics.heightPixels)}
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
  candleOverlay?.updateDisplaySize(metrics.widthPixels,metrics.heightPixels)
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
   val candleRegion=CandleRegionOverlay.cropRect(this,full.width,full.height)
   val roi=Bitmap.createBitmap(full,region.left,region.top,region.width(),region.height());roiBitmap=roi
   recognizer.process(InputImage.fromBitmap(roi,0)).addOnSuccessListener{result->
    try{
     val lines=result.textBlocks.flatMap{it.lines}.filter{it.boundingBox!=null}
     val ocr=JSONArray()
     lines.forEach{line->
      val box=line.boundingBox!!
      ocr.put(JSONObject().put("text",line.text)
       .put("left",box.left+region.left).put("top",box.top+region.top)
       .put("right",box.right+region.left).put("bottom",box.bottom+region.top))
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
       if(value!=null&&value>0) PriceHit(value,precision,box.right,(box.top+box.bottom)/2f+region.top)
       else null
      }.toList()
     }
     val selectedPrice=priceCandidates.maxWithOrNull(compareBy<PriceHit>{it.precision}.thenBy{it.right})
     val axisPrices=JSONArray()
     if(selectedPrice!=null) axisPrices.put(JSONObject()
      .put("price",selectedPrice.value).put("y",selectedPrice.y))

     val detectedCandles=detectCandles(full,candleRegion)
     val payload=JSONObject().put("width",full.width).put("height",full.height)
      .put("deviceTime",capturedAt).put("symbol","UNKNOWN").put("timeframe","UNKNOWN")
      .put("price",selectedPrice?.value).put("pricePrecision",selectedPrice?.precision?:0)
      .put("axisPrices",axisPrices).put("ocr",ocr).put("candles",detectedCandles)
      .put("detectedCandleCount",detectedCandles.length())
      .put("candleDetectionMode","FULL_RESOLUTION_COLOR_COLUMNS")
      .put("candleLookback",getSharedPreferences("vision",Context.MODE_PRIVATE).getInt("candle_lookback",5))
      .put("candleRegion",JSONObject().put("left",candleRegion.left).put("top",candleRegion.top)
       .put("right",candleRegion.right).put("bottom",candleRegion.bottom))
      .put("ocrLatencyMs",(System.currentTimeMillis()-capturedAt).coerceAtLeast(0L))
      .put("priceReadSource","APK_FLOATING_ROI")
      .put("chart",JSONObject().put("capture","floating-price-roi")
       .put("priceRegion",JSONObject().put("left",region.left).put("top",region.top)
        .put("right",region.right).put("bottom",region.bottom)))
     roi.recycle();roiBitmap=null
     upload(payload,full)
     full.recycle();bitmap=null
     busy.set(false)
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
  // Keep a diagnostic screenshot occasionally, but avoid JPEG/base64 work on every live price frame.
  val now=System.currentTimeMillis()
  if(now-lastImageUploadAt>=5000L){
   try{
    val left=(source.width*.08f).toInt().coerceAtLeast(0)
    val top=(source.height*.10f).toInt().coerceAtLeast(0)
    val right=(source.width*.93f).toInt().coerceAtMost(source.width)
    val bottom=(source.height*.90f).toInt().coerceAtMost(source.height)
    val crop=Bitmap.createBitmap(source,left,top,(right-left).coerceAtLeast(1),(bottom-top).coerceAtLeast(1))
    val scale=minOf(1f,960f/crop.width,1200f/crop.height)
    val resized=if(scale<1f)Bitmap.createScaledBitmap(crop,(crop.width*scale).toInt().coerceAtLeast(1),(crop.height*scale).toInt().coerceAtLeast(1),true) else crop
    if(resized!==crop)crop.recycle()
    val output=ByteArrayOutputStream()
    resized.compress(Bitmap.CompressFormat.JPEG,55,output)
    resized.recycle()
    val jpeg=output.toByteArray()
    if(jpeg.isNotEmpty()&&jpeg.size<=3_750_000){
     payload.put("imageMimeType","image/jpeg").put("imageBase64",Base64.encodeToString(jpeg,Base64.NO_WRAP))
     lastImageUploadAt=now
    }
   }catch(e:Exception){android.util.Log.w("BrokerVision","Optional chart image encoding failed: ${e.message}")}
  }
  // Replace stale queued data with the freshest OCR result; do not build an ever-growing backlog.
  pendingUpload.set(payload)
  startUploadWorker()
 }
 private fun startUploadWorker(){
  if(!uploadWorkerRunning.compareAndSet(false,true))return
  Thread{
   try{
    while(true){
     val next=pendingUpload.getAndSet(null)?:break
     var connection:HttpURLConnection?=null
     try{
      val body=next.toString().toByteArray(Charsets.UTF_8)
      connection=(URL("$endpoint/api/vision/frame").openConnection() as HttpURLConnection).apply{
       requestMethod="POST";connectTimeout=2500;readTimeout=2500;doOutput=true;useCaches=false
       setRequestProperty("Content-Type","application/json");setRequestProperty("Authorization","Bearer $token")
       setFixedLengthStreamingMode(body.size)
      }
      connection.outputStream.use{it.write(body)}
      val code=connection.responseCode
      val stream=if(code in 200..299)connection.inputStream else connection.errorStream
      val response=stream?.bufferedReader()?.use{it.readText()}.orEmpty()
      if(code in 200..299)android.util.Log.i("BrokerVision","Frame accepted HTTP $code: $response")
      else android.util.Log.w("BrokerVision","Frame rejected HTTP $code: $response")
     }catch(e:Exception){android.util.Log.w("BrokerVision","Upload failed")}
     finally{connection?.disconnect()}
    }
   }finally{
    uploadWorkerRunning.set(false)
    // Close the race where a new OCR result arrived as the worker was exiting.
    if(pendingUpload.get()!=null)startUploadWorker()
   }
  }.start()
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
  try{candleOverlay?.remove()}catch(_:Exception){};candleOverlay=null
  try{display?.release()}catch(_:Exception){};display=null
  try{reader?.setOnImageAvailableListener(null,null)}catch(_:Exception){}
  try{reader?.close()}catch(_:Exception){};reader=null
  try{projection?.stop()}catch(_:Exception){};projection=null
  try{worker?.quitSafely()}catch(_:Exception){}
  worker=null;handler=null
  busy.set(false);pendingUpload.set(null)
 }
 override fun onDestroy(){
  stopCaptureSession()
  try{recognizer.close()}catch(_:Exception){}
  super.onDestroy()
 }
}