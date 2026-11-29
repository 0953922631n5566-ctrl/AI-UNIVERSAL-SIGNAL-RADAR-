package com.aiuniversal.signalradar

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.drawable.GradientDrawable
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.util.DisplayMetrics
import kotlin.math.max
import kotlin.math.min

/**
 * Transparent, pass-through ROI frame. Only the five small handles receive touches;
 * the chart area itself remains touchable by the broker app underneath.
 */
class RoiOverlayController(private val context: Context) {
    private val wm = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val prefs = context.getSharedPreferences("vision_roi", Context.MODE_PRIVATE)
    private val density = context.resources.displayMetrics.density
    private val metrics = DisplayMetrics().also {
        @Suppress("DEPRECATION")
        wm.defaultDisplay.getRealMetrics(it)
    }
    private val screenW = metrics.widthPixels
    private val screenH = metrics.heightPixels
    private val handleSize = (34 * density).toInt()
    private val minSize = (120 * density).toInt()
    private var left = (prefs.getFloat("left", .05f) * screenW).toInt()
    private var top = (prefs.getFloat("top", .10f) * screenH).toInt()
    private var right = (prefs.getFloat("right", .95f) * screenW).toInt()
    private var bottom = (prefs.getFloat("bottom", .90f) * screenH).toInt()
    private val frame = FrameView()
    private val handles = mutableListOf<View>()
    private var shown = false

    fun show() {
        if (shown) return
        val frameParams = WindowManager.LayoutParams(
            screenW, screenH,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply { gravity = Gravity.TOP or Gravity.START }
        wm.addView(frame, frameParams)
        repeat(5) { index ->
            val handle = View(context).apply {
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.argb(220, 18, 190, 170))
                    setStroke((2 * density).toInt(), Color.WHITE)
                }
                setOnTouchListener(makeTouchListener(index))
            }
            handles.add(handle)
            val params = WindowManager.LayoutParams(
                handleSize, handleSize,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
            ).apply { gravity = Gravity.TOP or Gravity.START }
            wm.addView(handle, params)
        }
        shown = true
        updateWindows()
    }

    fun hide() {
        if (!shown) return
        handles.forEach { try { wm.removeView(it) } catch (_: Exception) {} }
        handles.clear()
        try { wm.removeView(frame) } catch (_: Exception) {}
        shown = false
    }

    private fun makeTouchListener(index: Int) = View.OnTouchListener { view, event ->
        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                view.setTag(android.R.id.custom, floatArrayOf(event.rawX, event.rawY, left.toFloat(), top.toFloat(), right.toFloat(), bottom.toFloat()))
                true
            }
            MotionEvent.ACTION_MOVE -> {
                val start = view.getTag(android.R.id.custom) as? FloatArray ?: return@OnTouchListener true
                val dx = (event.rawX - start[0]).toInt()
                val dy = (event.rawY - start[1]).toInt()
                val l0 = start[2].toInt(); val t0 = start[3].toInt()
                val r0 = start[4].toInt(); val b0 = start[5].toInt()
                when (index) {
                    0 -> { left = (l0 + dx).coerceIn(0, right - minSize); top = (t0 + dy).coerceIn(0, bottom - minSize) }
                    1 -> { right = (r0 + dx).coerceIn(left + minSize, screenW); top = (t0 + dy).coerceIn(0, bottom - minSize) }
                    2 -> { left = (l0 + dx).coerceIn(0, right - minSize); bottom = (b0 + dy).coerceIn(top + minSize, screenH) }
                    3 -> { right = (r0 + dx).coerceIn(left + minSize, screenW); bottom = (b0 + dy).coerceIn(top + minSize, screenH) }
                    4 -> {
                        val width = r0 - l0; val height = b0 - t0
                        val nl = (l0 + dx).coerceIn(0, screenW - width)
                        val nt = (t0 + dy).coerceIn(0, screenH - height)
                        left = nl; top = nt; right = nl + width; bottom = nt + height
                    }
                }
                persist()
                updateWindows()
                true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> true
            else -> true
        }
    }

    private fun persist() {
        prefs.edit()
            .putFloat("left", left.toFloat() / screenW)
            .putFloat("top", top.toFloat() / screenH)
            .putFloat("right", right.toFloat() / screenW)
            .putFloat("bottom", bottom.toFloat() / screenH)
            .apply()
    }

    private fun updateWindows() {
        if (!shown) return
        frame.setRoi(left, top, right, bottom)
        val centers = arrayOf(
            left to top, right to top, left to bottom, right to bottom,
            ((left + right) / 2) to top
        )
        handles.forEachIndexed { index, handle ->
            val params = handle.layoutParams as WindowManager.LayoutParams
            params.x = centers[index].first - handleSize / 2
            params.y = centers[index].second - handleSize / 2
            try { wm.updateViewLayout(handle, params) } catch (_: Exception) {}
        }
    }

    private inner class FrameView : View(context) {
        private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.rgb(18, 230, 190)
            style = Paint.Style.STROKE
            strokeWidth = 2.5f * density
        }
        private val shade = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.argb(24, 18, 230, 190)
            style = Paint.Style.FILL
        }
        private val rect = RectF()
        fun setRoi(l: Int, t: Int, r: Int, b: Int) {
            rect.set(l.toFloat(), t.toFloat(), r.toFloat(), b.toFloat())
            invalidate()
        }
        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            canvas.drawRect(rect, shade)
            canvas.drawRect(rect, paint)
        }
    }
}
