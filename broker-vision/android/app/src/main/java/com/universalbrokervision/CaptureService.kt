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
   .setContentTitle("Broker Vision AI").setContentText("กำลังจับภาพหน้าจอและอ่านกราฟ").setOngoing(true).build()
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
  var full:Bitmap?=null
  var roi:Bitmap?=null
  try{
   val capturedBitmap=toBitmap(image)
   full=capturedBitmap
   image.close()
   val region=PriceRegionOverlay.cropRect(this,capturedBitmap.width,capturedBitmap.height)
   roi=Bitmap.createBitmap(capturedBitmap,region.left,region.top,region.width(),region.height())
   val frameBitmap=capturedBitmap
   val roiBitmap=roi
   recognizer.process(InputImage.fromBitmap(roiBitmap,0)).addOnSuccessListener{result->
    try{
     val lines=result.textBlocks.flatMap{it.lines}.filter{it.boundingBox!=null}
     val ocr=JSONArray()
     data class PriceHit(val value:Double,val precision:Int,val right:Int)
     val pattern=Regex("""(?<!\d)(\d{1,12})[.,](\d{1,10})(?!\d)""")
     val candidates=mutableListOf<PriceHit>()
     lines.forEach{line->
      val box=line.boundingBox?:return@forEach
      ocr.put(JSONObject().put("text",line.text)
       .put("left",box.left+region.left).put("top",box.top+region.top)
       .put("right",box.right+region.left).put("bottom",box.bottom+region.top))
      pattern.findAll(line.text.trim()).forEach{match->
       val value=(match.groupValues[1]+"."+match.groupValues[2]).toDoubleOrNull()
       val precision=match.groupValues[2].length
       if(value!=null&&value>0)candidates.add(PriceHit(value,precision,box.right))
      }
     }
     // Only decimal numbers read inside the green user-selected price ROI are eligible.
     val selected=candidates.maxWithOrNull(compareBy<PriceHit>{it.precision}.thenBy{it.right})
     val payload=JSONObject().put("width",frameBitmap.width).put("height",frameBitmap.height)
      .put("deviceTime",capturedAt).put("symbol","UNKNOWN").put("timeframe","UNKNOWN")
      .put("price",selected?.value).put("pricePrecision",selected?.precision?:0)
      .put("ocr",ocr).put("candles",JSONArray())
      .put("ocrLatencyMs",(System.currentTimeMillis()-capturedAt).coerceAtLeast(0L))
      .put("priceReadSource","APK_GREEN_PRICE_ROI_ONLY")
      .put("chart",JSONObject().put("capture","price-roi-only")
       .put("priceRegion",JSONObject().put("left",region.left).put("top",region.top)
        .put("right",region.right).put("bottom",region.bottom)))
     queueUpload(payload)
    }catch(e:Exception){
     android.util.Log.w("BrokerVision","Price ROI processing failed: ${e.message}")
    }finally{
     try{roiBitmap.recycle()}catch(_:Exception){}
     try{frameBitmap.recycle()}catch(_:Exception){}
     busy.set(false)
    }
   }.addOnFailureListener{e->
    android.util.Log.w("BrokerVision","Price ROI OCR failed: ${e.message}")
    try{roiBitmap.recycle()}catch(_:Exception){}
    try{frameBitmap.recycle()}catch(_:Exception){}
    busy.set(false)
   }
  }catch(e:Exception){
   try{image.close()}catch(_:Exception){}
   try{roi?.recycle()}catch(_:Exception){}
   try{full?.recycle()}catch(_:Exception){}
   busy.set(false)
   android.util.Log.w("BrokerVision","Capture frame processing failed: ${e.message}")
  }
 }
 private fun toBitmap(image:Image):Bitmap {
  val plane=image.planes[0];val buffer:ByteBuffer=plane.buffer;val stride=plane.pixelStride
  val padded=Bitmap.createBitmap(image.width+((plane.rowStride-stride*image.width)/stride),image.height,Bitmap.Config.ARGB_8888)
  padded.copyPixelsFromBuffer(buffer);val cropped=Bitmap.createBitmap(padded,0,0,image.width,image.height);padded.recycle();return cropped
 }
 private val uploadLock=Any()
 @Volatile private var pendingPayload:JSONObject?=null
 private fun queueUpload(payload:JSONObject){
  var start=false
  synchronized(uploadLock){
   pendingPayload=payload
   if(!uploading.get()){uploading.set(true);start=true}
  }
  if(start)Thread{uploadPendingLoop()}.start()
 }
 /** Keep OCR independent from network latency; retain only the newest unsent price tick. */
 private fun uploadPendingLoop(){
  while(true){
   val payload=synchronized(uploadLock){
    val next=pendingPayload
    pendingPayload=null
    if(next==null){uploading.set(false);null}else next
   }?:return
   var c:HttpURLConnection?=null
   try{
    val body=payload.toString().toByteArray(Charsets.UTF_8)
    c=(URL("$endpoint/api/vision/frame").openConnection() as HttpURLConnection).apply{
     requestMethod="POST";connectTimeout=1800;readTimeout=1800;doOutput=true;useCaches=false
     setRequestProperty("Content-Type","application/json")
     setRequestProperty("Authorization","Bearer $token")
     setFixedLengthStreamingMode(body.size)
    }
    c.outputStream.use{it.write(body)}
    val code=c.responseCode
    val stream=if(code in 200..299)c.inputStream else c.errorStream
    val response=stream?.bufferedReader()?.use{it.readText()}.orEmpty()
    if(code in 200..299)android.util.Log.d("BrokerVision","Price tick accepted HTTP $code")
    else android.util.Log.w("BrokerVision","Price tick rejected HTTP $code: $response")
   }catch(e:Exception){android.util.Log.w("BrokerVision","Price tick upload failed: ${e.message}")}
   finally{c?.disconnect()}
  }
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