package com.familylog.app

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.MotionEvent
import android.view.View
import kotlin.math.hypot
import kotlin.math.min

// 3×3 점을 이어 그리는 패턴 입력 칸. 다 그리면 onDone("0-4-8-…")
class PatternView(c: Context) : View(c) {
    var onDone: ((String) -> Unit)? = null
    private val sel = mutableListOf<Int>()
    private var fx = -1f; private var fy = -1f
    private var bad = false
    private val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#B8C4BE") }
    private val on = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#1F5F4A") }
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#1F5F4A"); strokeWidth = 14f; strokeCap = Paint.Cap.ROUND; alpha = 170 }

    private fun cell(): Float = min(width, height) / 3f
    private fun cx(i: Int) = (width - cell() * 3) / 2 + cell() * (i % 3 + 0.5f)
    private fun cy(i: Int) = (height - cell() * 3) / 2 + cell() * (i / 3 + 0.5f)

    fun clear(error: Boolean = false) { sel.clear(); fx = -1f; bad = error; invalidate(); if (error) postDelayed({ bad = false; invalidate() }, 700) }

    override fun onMeasure(w: Int, h: Int) { val s = MeasureSpec.getSize(w); setMeasuredDimension(s, s) }

    override fun onDraw(cv: Canvas) {
        line.color = if (bad) Color.parseColor("#C0392B") else Color.parseColor("#1F5F4A")
        for (k in 1 until sel.size) cv.drawLine(cx(sel[k - 1]), cy(sel[k - 1]), cx(sel[k]), cy(sel[k]), line)
        if (sel.isNotEmpty() && fx >= 0) cv.drawLine(cx(sel.last()), cy(sel.last()), fx, fy, line)
        for (i in 0 until 9) {
            val r = cell() * (if (i in sel) 0.16f else 0.09f)
            cv.drawCircle(cx(i), cy(i), r, if (i in sel) on.apply { color = line.color } else dot)
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        when (e.action) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE -> {
                if (e.action == MotionEvent.ACTION_DOWN) { sel.clear(); bad = false }
                fx = e.x; fy = e.y
                for (i in 0 until 9) if (i !in sel && hypot(e.x - cx(i), e.y - cy(i)) < cell() * 0.32f) sel.add(i)
                invalidate()
            }
            MotionEvent.ACTION_UP -> {
                fx = -1f; invalidate()
                if (sel.isNotEmpty()) onDone?.invoke(sel.joinToString("-"))
            }
        }
        return true
    }
}
