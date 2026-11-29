package com.universalbrokervision.candles
import android.app.*
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.*
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.util.concurrent.atomic.AtomicBoolean

class CandleCaptureService:Service(){
 private var projection:MediaProjection?=null;private var reader:ImageReader?=null;private var display:android.hardware.display.VirtualDisplay?=null
 private var overlay:CandleRegionOverlay?=null;private var handler:Handler?=null;private var thread:HandlerThread?=null
 private var endpoint="";private var token="";private var last=0L;private val busy=AtomicBoolean(false)
 override fun onBind(i:Intent?)=null
 override fun onStartCommand(i:Intent?,flags:Int,startId:Int):Int{
  endpoint=i?.getStringExtra("endpoint").orEmpty();token=i?.getStringExtra("token").orEmpty()
  val channel="candle_capture";if(Build.VERSION.SDK_INT>=26)getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(channel,"Candle capture",NotificationManager.IMPORTANCE_LOW))
  val n=NotificationCompat.Builder(this,channel).setSmallIcon(android.R.drawable.ic_menu_camera).setContentTitle("Broker Candle Vision").setContentText("กำลังสแกนแท่งเทียนในกรอบสีเหลือง").setOngoing(true).build()
  if(Build.VERSION.SDK_INT>=29)startForeground(902,n,android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION) else startForeground(902,n)
  val data=if(Build.VERSION.SDK_INT>=33)i?.getParcelableExtra("resultData",Intent::class.java) else @Suppress("DEPRECATION") (i?.getParcelableExtra("resultData") as? Intent)
  if(data==null){stopSelf();return START_NOT_STICKY}
  val m=getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
  projection=m.getMediaProjection(i!!.getIntExtra("resultCode",0),data)
  val metrics=resources.displayMetrics;val w=metrics.widthPixels;val h=metrics.heightPixels
  overlay=CandleRegionOverlay(this).also{it.show()}
  thread=HandlerThread("candle-frame").also{it.start()};handler=Handler(thread!!.looper)
  val dm=(getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay
  val real=android.util.DisplayMetrics();@Suppress("DEPRECATION") dm.getRealMetrics(real)
  reader=ImageReader.newInstance(real.widthPixels,real.heightPixels,PixelFormat.RGBA_8888,2)
  reader!!.setOnImageAvailableListener({src->val image=src.acquireLatestImage()?:return@setOnImageAvailableListener;val now=System.currentTimeMillis();if(now-last<350||!busy.compareAndSet(false,true)){image.close();return@setOnImageAvailableListener};last=now;process(image,now)},handler)
  projection!!.registerCallback(object:MediaProjection.Callback(){override fun onStop(){stopSelf()}},handler)
  display=projection!!.createVirtualDisplay("CandleOnly",real.widthPixels,real.heightPixels,real.densityDpi,DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader!!.surface,null,handler)
  return START_NOT_STICKY
 }
 private fun process(image:Image,at:Long){
  try{
   val plane=image.planes[0];val b=plane.buffer;val px=plane.pixelStride;val padded=Bitmap.createBitmap(image.width+(plane.rowStride-px*image.width)/px,image.height,Bitmap.Config.ARGB_8888);padded.copyPixelsFromBuffer(b);val full=Bitmap.createBitmap(padded,0,0,image.width,image.height);padded.recycle();image.close()
   val r=overlay!!.rect(full.width,full.height);val crop=Bitmap.createBitmap(full,r.left,r.top,r.width(),r.height());val candles=scan(crop)
   val payload=JSONObject().put("width",crop.width).put("height",crop.height).put("deviceTime",at).put("frameId",at.toString()).put("sessionId",getSharedPreferences("candle_apk",Context.MODE_PRIVATE).getString("installation_id","android-session")).put("captureSource","APK2_CANDLE_ONLY").put("priceReadSource","APK1_ONLY").put("price",JSONObject.NULL).put("candles",candles).put("detectedCandleCount",candles.length()).put("candleDetectionMode","ROI_COLOR_BODY_SCAN").put("candleRegion",JSONObject().put("left",r.left).put("top",r.top).put("right",r.right).put("bottom",r.bottom))
   crop.recycle();full.recycle();upload(payload)
  }catch(e:Exception){android.util.Log.e("CandleAPK2","frame error",e);busy.set(false);try{image.close()}catch(_:Exception){}}
 }
 private fun scan(b:Bitmap):JSONArray{
  val out=JSONArray();val w=b.width;val h=b.height
  // Build per-column colored runs, then merge adjacent columns into one body cluster.
  data class Col(val x:Int,val color:String,val top:Int,val bottom:Int)
  val cols=mutableListOf<Col>()
  for(x in 0 until w){var best=0;var bt=0;var bb=0;var bc=""
   var run=0;var rt=0;var rc=""
   for(y in 0 until h){val c=b.getPixel(x,y);val red=Color.red(c);val green=Color.green(c);val blue=Color.blue(c)
    val kind=when{green>red*1.18&&green>blue*1.05&&green>65->"GREEN";red>green*1.18&&red>blue*1.05&&red>70->"RED";else->""}
    if(kind.isNotEmpty()&&kind==rc){run++}else{if(run>best){best=run;bt=rt;bb=y-1;bc=rc};run=if(kind.isEmpty())0 else 1;rt=y;rc=kind}
   };if(run>best){best=run;bt=rt;bb=h-1;bc=rc};if(best>=3)cols.add(Col(x,bc,bt,bb))
  }
  val groups=mutableListOf<MutableList<Col>>();cols.forEach{c->val g=groups.lastOrNull();if(g!=null&&c.x-g.last().x<=3)g.add(c)else groups.add(mutableListOf(c))}
  groups.forEach{g->val color=g.groupingBy{it.color}.eachCount().maxByOrNull{it.value}?.key?:return@forEach;val same=g.filter{it.color==color};if(same.size<3)return@forEach
   val left=same.minOf{it.x};val right=same.maxOf{it.x};val top=same.minOf{it.top};val bottom=same.maxOf{it.bottom};if(bottom-top<2)return@forEach
   // Extend the detected body to its same-color upper/lower wick inside this candle's columns.
   var wickTop=top;var wickBottom=bottom
   for(x in left..right)for(y in 0 until h){
    val p=b.getPixel(x,y);val red=Color.red(p);val green=Color.green(p);val blue=Color.blue(p)
    val sameColor=if(color=="GREEN")green>red*1.18&&green>blue*1.05&&green>65 else red>green*1.18&&red>blue*1.05&&red>70
    if(sameColor){wickTop=minOf(wickTop,y);wickBottom=maxOf(wickBottom,y)}
   }
   out.put(JSONObject().put("x",(left+right)/2).put("xLeft",left).put("xRight",right).put("pixelWidth",right-left+1).put("color",color).put("bodyTopY",top).put("bodyBottomY",bottom).put("openY",if(color=="GREEN")bottom else top).put("closeY",if(color=="GREEN")top else bottom).put("highY",wickTop).put("lowY",wickBottom).put("bodyHeight",bottom-top))
  };return out
 }
 private fun upload(body:JSONObject){Thread{var c:HttpURLConnection?=null;try{val bytes=body.toString().toByteArray();c=(URL("$endpoint/api/vision/candle-frame").openConnection() as HttpURLConnection).apply{requestMethod="POST";connectTimeout=3000;readTimeout=3000;doOutput=true;setRequestProperty("Content-Type","application/json");setRequestProperty("Authorization","Bearer $token")};c.outputStream.use{it.write(bytes)};android.util.Log.i("CandleAPK2","upload HTTP ${c.responseCode}")}catch(e:Exception){android.util.Log.w("CandleAPK2","upload failed ${e.message}")}finally{c?.disconnect();busy.set(false)}}.start()}
 override fun onDestroy(){try{overlay?.remove();display?.release();reader?.close();projection?.stop();thread?.quitSafely()}catch(_:Exception){};super.onDestroy()}
}
