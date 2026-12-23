package com.familylog.app

import androidx.activity.ComponentActivity
import android.graphics.Color
import android.os.Bundle
import android.text.InputType
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

// 글자·버튼으로만 만드는 간단한 화면 (처음 화면, 설치, 준비 점검에서 같이 써요)
abstract class FormActivity : ComponentActivity() {
    protected lateinit var box: LinearLayout
    protected val d by lazy { resources.displayMetrics.density }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((20 * d).toInt(), (24 * d).toInt(), (20 * d).toInt(), (48 * d).toInt())
            setBackgroundColor(Color.WHITE)
        }
        setContentView(Bars.wrap(this, ScrollView(this).apply { addView(box) }))
    }

    protected fun clear() = box.removeAllViews()
    protected fun title(s: String) = box.addView(TextView(this).apply { text = s; textSize = 24f; setTextColor(Color.parseColor("#1F2A44")); paint.isFakeBoldText = true; setPadding(0, 0, 0, (8 * d).toInt()) })
    protected fun h(s: String) = box.addView(TextView(this).apply { text = s; textSize = 18f; setTextColor(Color.parseColor("#1F5F4A")); setPadding(0, (18 * d).toInt(), 0, (6 * d).toInt()); paint.isFakeBoldText = true })
    protected fun p(s: String, color: String = "#555555", size: Float = 15f): TextView {
        val t = TextView(this).apply { text = s; textSize = size; setTextColor(Color.parseColor(color)); setPadding(0, 0, 0, (8 * d).toInt()); setLineSpacing(0f, 1.25f) }
        box.addView(t); return t
    }
    protected fun b(s: String, primary: Boolean = false, f: () -> Unit): Button {
        val btn = Button(this).apply {
            text = s; isAllCaps = false; textSize = 16f
            if (primary) { setBackgroundColor(Color.parseColor("#2F6FD8")); setTextColor(Color.WHITE) }
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = (8 * d).toInt() }
            setOnClickListener { f() }
        }
        box.addView(btn); return btn
    }
    protected fun input(hint: String, secret: Boolean = false, value: String = ""): EditText {
        val e = EditText(this).apply {
            this.hint = hint; textSize = 16f; setText(value)
            inputType = if (secret) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
        }
        box.addView(e); return e
    }
    protected fun gap(dp: Int = 12) = box.addView(View(this).apply { layoutParams = LinearLayout.LayoutParams(1, (dp * d).toInt()) })
}
