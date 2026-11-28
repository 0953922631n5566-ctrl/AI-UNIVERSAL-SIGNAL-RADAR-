package com.universalbrokervision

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

/** Independent chart-only ROI. Price OCR continues to use PriceRegionOverlay. */
class CandleRegionOverlay(private val context: Context) {
    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val prefs = context.getSharedPreferences("vision_candle_region", Context.MODE_PRIVATE)
    private var overlayView: RegionView? = null
    private var params: WindowManager.LayoutParams? = null
    private var screenWidth = context.resources.displayMetrics.widthPixels
    private var screenHeight = context.resources.displayMetrics.heightPixels

    fun show(width: Int = screenWidth, height: Int = screenHeight) {
        if (!Settings.canDrawOverlays(context) || overlayView != null) return
        screenWidth = width.coerceAtLeast(1); screenHeight = height.coerceAtLeast(1)
        val w = (prefs.getFloat(KEY_W, 0.52f) * screenWidth).toInt().coerceIn(MIN_WIDTH, screenWidth)
        val h = (prefs.getFloat(KEY_H, 0.52f) * screenHeight).toInt().coerceIn(MIN_HEIGHT, screenHeight)
        val x = (prefs.getFloat(KEY_X, 0.13f) * screenWidth).toInt().coerceIn(0, screenWidth - w)
        val y = (prefs.getFloat(KEY_Y, 0.16f) * screenHeight).toInt().coerceIn(0, screenHeight - h)
        val layout = WindowManager.LayoutParams(w, h,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT).apply {
            gravity = Gravity.TOP or Gravity.LEFT; this.x = x; this.y = y
        }
        val view = RegionView(context) { savePosition() }
        try { windowManager.addView(view, layout); params = layout; overlayView = view }
        catch (e: Exception) { android.util.Log.e(TAG, "Unable to show candle region", e) }
    }

    fun updateDisplaySize(width: Int, height: Int) {
        screenWidth = width.coerceAtLeast(1); screenHeight = height.coerceAtLeast(1)
        val p = params ?: return
        p.width = (prefs.getFloat(KEY_W, 0.52f) * screenWidth).toInt().coerceIn(MIN_WIDTH, screenWidth)
        p.height = (prefs.getFloat(KEY_H, 0.52f) * screenHeight).toInt().coerceIn(MIN_HEIGHT, screenHeight)
        p.x = (prefs.getFloat(KEY_X, 0.13f) * screenWidth).toInt().coerceIn(0, screenWidth - p.width)
        p.y = (prefs.getFloat(KEY_Y, 0.16f) * screenHeight).toInt().coerceIn(0, screenHeight - p.height)
        try { windowManager.updateViewLayout(overlayView, p) } catch (_: Exception) { }
    }

    fun remove() {
        val view = overlayView ?: return
        try { windowManager.removeView(view) } catch (_: Exception) { }
        overlayView = null; params = null
    }

    private fun savePosition() {
        val p = params ?: return
        prefs.edit().putFloat(KEY_X, p.x.toFloat() / screenWidth)
            .putFloat(KEY_Y, p.y.toFloat() / screenHeight)
            .putFloat(KEY_W, p.width.toFloat() / screenWidth)
            .putFloat(KEY_H, p.height.toFloat() / screenHeight).apply()
    }

    private inner class RegionView(context: Context, private val onChanged: () -> Unit) : View(context) {
        private val border = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(220, 255, 214, 0); style = Paint.Style.STROKE
            strokeWidth = 2.4f * resources.displayMetrics.density
        }
        private val handle = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(235, 255, 214, 0) }
        private val handleSize = 24f * resources.displayMetrics.density
        private var downX = 0f; private var downY = 0f
        private var startX = 0; private var startY = 0; private var startW = 0; private var startH = 0
        private var resizing = false
        private var lastRawX = 0f; private var lastRawY = 0f
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas); val inset = border.strokeWidth
            canvas.drawRect(inset, inset, width - inset, height - inset, border)
            canvas.drawCircle(width - handleSize / 2, height - handleSize / 2, handleSize / 2, handle)
        }
        override fun onTouchEvent(event: MotionEvent): Boolean {
            val p = params ?: return false
            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    downX = event.rawX; downY = event.rawY; lastRawX = event.rawX; lastRawY = event.rawY; startX = p.x; startY = p.y
                    startW = p.width; startH = p.height
                    resizing = event.x >= width - handleSize * 1.5f && event.y >= height - handleSize * 1.5f
                    return true
                }
                MotionEvent.ACTION_MOVE -> {
                    lastRawX = event.rawX; lastRawY = event.rawY
                    val dx = event.rawX - downX; val dy = event.rawY - downY
                    if (resizing) {
                        val targetW = (startW + dx).toInt().coerceIn(MIN_WIDTH, (screenWidth - p.x).coerceAtLeast(MIN_WIDTH))
                        val targetH = (startH + dy).toInt().coerceIn(MIN_HEIGHT, (screenHeight - p.y).coerceAtLeast(MIN_HEIGHT))
                        p.width = (p.width + (targetW - p.width) * 0.82f).toInt().coerceIn(MIN_WIDTH, screenWidth - p.x)
                        p.height = (p.height + (targetH - p.height) * 0.82f).toInt().coerceIn(MIN_HEIGHT, screenHeight - p.y)
                    } else {
                        val targetX = (startX + dx).toInt().coerceIn(0, (screenWidth - p.width).coerceAtLeast(0))
                        val targetY = (startY + dy).toInt().coerceIn(0, (screenHeight - p.height).coerceAtLeast(0))
                        p.x = (p.x + (targetX - p.x) * 0.82f).toInt().coerceIn(0, (screenWidth - p.width).coerceAtLeast(0))
                        p.y = (p.y + (targetY - p.y) * 0.82f).toInt().coerceIn(0, (screenHeight - p.height).coerceAtLeast(0))
                    }
                    try { windowManager.updateViewLayout(this, p) } catch (_: Exception) { }
                    invalidate(); return true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    val dx = lastRawX - downX; val dy = lastRawY - downY
                    if (resizing) {
                        p.width = (startW + dx).toInt().coerceIn(MIN_WIDTH, (screenWidth - p.x).coerceAtLeast(MIN_WIDTH))
                        p.height = (startH + dy).toInt().coerceIn(MIN_HEIGHT, (screenHeight - p.y).coerceAtLeast(MIN_HEIGHT))
                    } else {
                        p.x = (startX + dx).toInt().coerceIn(0, (screenWidth - p.width).coerceAtLeast(0))
                        p.y = (startY + dy).toInt().coerceIn(0, (screenHeight - p.height).coerceAtLeast(0))
                    }
                    try { windowManager.updateViewLayout(this, p) } catch (_: Exception) { }
                    onChanged(); performClick(); return true
                }
            }
            return true
        }
        override fun performClick(): Boolean { super.performClick(); return true }
    }

    companion object {
        private const val TAG = "BrokerVisionCandles"
        private const val KEY_X = "candle_x"; private const val KEY_Y = "candle_y"
        private const val KEY_W = "candle_w"; private const val KEY_H = "candle_h"
        private const val MIN_WIDTH = 140; private const val MIN_HEIGHT = 100
        fun cropRect(context: Context, bitmapWidth: Int, bitmapHeight: Int): Rect {
            val prefs = context.getSharedPreferences("vision_candle_region", Context.MODE_PRIVATE)
            val w = (prefs.getFloat(KEY_W, 0.52f) * bitmapWidth).toInt().coerceIn(1, bitmapWidth)
            val h = (prefs.getFloat(KEY_H, 0.52f) * bitmapHeight).toInt().coerceIn(1, bitmapHeight)
            val x = (prefs.getFloat(KEY_X, 0.13f) * bitmapWidth).toInt().coerceIn(0, bitmapWidth - w)
            val y = (prefs.getFloat(KEY_Y, 0.16f) * bitmapHeight).toInt().coerceIn(0, bitmapHeight - h)
            return Rect(x, y, x + w, y + h)
        }
    }
}
