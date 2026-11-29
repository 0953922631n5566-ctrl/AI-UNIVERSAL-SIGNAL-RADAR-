package com.universalbrokervision.candles
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager

class CandleRegionOverlay(private val context:Context){
 private val wm=context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
 private val prefs=context.getSharedPreferences("candle_roi",0)
 private var view:RegionView?=null;private var params:WindowManager.LayoutParams?=null
 private var sw=context.resources.displayMetrics.widthPixels;private var sh=context.resources.displayMetrics.heightPixels
 fun show(){
  if(!Settings.canDrawOverlays(context)||view!=null)return
  val w=(prefs.getFloat("w",.72f)*sw).toInt().coerceIn(140,sw);val h=(prefs.getFloat("h",.58f)*sh).toInt().coerceIn(100,sh)
  val p=WindowManager.LayoutParams(w,h,WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_SECURE,PixelFormat.TRANSLUCENT).apply{gravity=Gravity.TOP or Gravity.LEFT;x=(prefs.getFloat("x",.14f)*sw).toInt().coerceIn(0,sw-w);y=(prefs.getFloat("y",.18f)*sh).toInt().coerceIn(0,sh-h)}
  val v=RegionView(context);wm.addView(v,p);params=p;view=v
 }
 fun remove(){view?.let{try{wm.removeView(it)}catch(_:Exception){}};view=null;params=null}
 fun rect(bw:Int,bh:Int):Rect{val w=(prefs.getFloat("w",.72f)*bw).toInt().coerceIn(1,bw);val h=(prefs.getFloat("h",.58f)*bh).toInt().coerceIn(1,bh);val x=(prefs.getFloat("x",.14f)*bw).toInt().coerceIn(0,bw-w);val y=(prefs.getFloat("y",.18f)*bh).toInt().coerceIn(0,bh-h);return Rect(x,y,x+w,y+h)}
 private inner class RegionView(c:Context):View(c){
  private val paint=Paint(3).apply{color=Color.YELLOW;style=Paint.Style.STROKE;strokeWidth=5f}
  private val fill=Paint(3).apply{color=Color.YELLOW}
  private var sx=0f;private var sy=0f;private var px=0;private var py=0;private var pw=0;private var ph=0;private var resize=false
  override fun onDraw(c:Canvas){c.drawRect(2f,2f,width-2f,height-2f,paint);c.drawCircle(width-14f,height-14f,12f,fill)}
  override fun onTouchEvent(e:MotionEvent):Boolean{val p=params?:return false
   when(e.actionMasked){
    MotionEvent.ACTION_DOWN->{sx=e.rawX;sy=e.rawY;px=p.x;py=p.y;pw=p.width;ph=p.height;resize=e.x>width-45&&e.y>height-45;return true}
    MotionEvent.ACTION_MOVE->{val dx=(e.rawX-sx).toInt();val dy=(e.rawY-sy).toInt();if(resize){p.width=(pw+dx).coerceIn(140,(sw-p.x).coerceAtLeast(140));p.height=(ph+dy).coerceIn(100,(sh-p.y).coerceAtLeast(100))}else{p.x=(px+dx).coerceIn(0,(sw-p.width).coerceAtLeast(0));p.y=(py+dy).coerceIn(0,(sh-p.height).coerceAtLeast(0))};try{wm.updateViewLayout(this,p)}catch(_:Exception){};invalidate();return true}
    MotionEvent.ACTION_UP->{prefs.edit().putFloat("x",p.x.toFloat()/sw).putFloat("y",p.y.toFloat()/sh).putFloat("w",p.width.toFloat()/sw).putFloat("h",p.height.toFloat()/sh).apply();performClick();return true}
   };return true
  }
  override fun performClick():Boolean{super.performClick();return true}
 }
}
