package com.universalbrokervision.candles
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

class MainActivity:AppCompatActivity(){
 private val captureRequest=4107; private val overlayRequest=4108
 private val prefs by lazy{getSharedPreferences("candle_apk",Context.MODE_PRIVATE)}
 private lateinit var endpoint:EditText; private lateinit var status:TextView
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState)
  val pad=(18*resources.displayMetrics.density).toInt()
  val root=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL;setPadding(pad,pad,pad,pad)}
  root.addView(TextView(this).apply{text="BROKER CANDLE VISION · APK 2";textSize=22f})
  root.addView(TextView(this).apply{text="แอปแยกสำหรับจับภาพแท่งเทียนเท่านั้น · ไม่อ่านราคา · ไม่ส่งคำสั่งซื้อขาย"})
  root.addView(TextView(this).apply{text="กรอบสีเหลืองใช้ลากเพื่อย้าย และลากมุมขวาล่างเพื่อปรับขนาด ครอบแท่งเทียนย้อนหลังทั้งหมดที่ต้องการ"})
  endpoint=EditText(this).apply{hint="HTTPS API URL";setText(prefs.getString("endpoint","https://universal-broker-vision-api.onrender.com"))}
  root.addView(endpoint)
  status=TextView(this).apply{text="พร้อมเริ่มจับภาพ"};root.addView(status)
  root.addView(Button(this).apply{text="เริ่มจับภาพแท่งเทียน";setOnClickListener{startFlow()}})
  root.addView(Button(this).apply{text="หยุดจับภาพ";setOnClickListener{stopService(Intent(this@MainActivity,CandleCaptureService::class.java));status.text="หยุดแล้ว"}})
  setContentView(root)
 }
 private fun startFlow(){
  if(!Settings.canDrawOverlays(this)){startActivityForResult(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:$packageName")),overlayRequest);return}
  val base=endpoint.text.toString().trim().trimEnd('/')
  if(!base.startsWith("https://")){status.text="ต้องใช้ HTTPS API";return}
  prefs.edit().putString("endpoint",base).apply();status.text="กำลังลงทะเบียนอุปกรณ์…"
  Thread{
   var c:HttpURLConnection?=null
   try{
    val id=prefs.getString("installation_id",null)?:UUID.randomUUID().toString().also{prefs.edit().putString("installation_id",it).apply()}
    c=(URL("$base/api/vision/enroll").openConnection() as HttpURLConnection).apply{requestMethod="POST";connectTimeout=12000;readTimeout=12000;doOutput=true;setRequestProperty("Content-Type","application/json")}
    c.outputStream.use{it.write(JSONObject().put("installationId",id).toString().toByteArray())}
    val code=c.responseCode;val stream=if(code in 200..299)c.inputStream else c.errorStream
    val body=stream.bufferedReader().use{it.readText()};if(code !in 200..299)error("HTTP $code $body")
    val token=JSONObject(body).getString("token");prefs.edit().putString("token",token).apply()
    runOnUiThread{val m=getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager;startActivityForResult(m.createScreenCaptureIntent(),captureRequest)}
   }catch(e:Exception){runOnUiThread{status.text="เชื่อมต่อไม่สำเร็จ: ${e.message}"}}
   finally{c?.disconnect()}
  }.start()
 }
 @Deprecated("MediaProjection consent result")
 override fun onActivityResult(requestCode:Int,resultCode:Int,data:Intent?){super.onActivityResult(requestCode,resultCode,data)
  if(requestCode==overlayRequest){if(Settings.canDrawOverlays(this))startFlow();return}
  if(requestCode!=captureRequest)return
  if(resultCode!=Activity.RESULT_OK||data==null){status.text="ไม่ได้อนุญาตจับภาพ";return}
  val i=Intent(this,CandleCaptureService::class.java).apply{putExtra("resultCode",resultCode);putExtra("resultData",data);putExtra("endpoint",prefs.getString("endpoint",""));putExtra("token",prefs.getString("token",""))}
  ContextCompat.startForegroundService(this,i);status.text="เริ่มจับภาพแท่งเทียนแล้ว · สลับไปหน้าโบรกเกอร์ได้"
 }
}
