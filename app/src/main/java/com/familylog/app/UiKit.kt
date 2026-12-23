package com.familylog.app

import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity

// 글자·버튼으로만 만드는 화면 꾸미기 (처음 화면, 서버 만들기, 준비 점검에서 같이 써요)
//  · 연회색 바탕 위에 흰 카드, 둥근 버튼, 넉넉한 줄 간격
abstract class FormActivity : ComponentActivity() {
    protected lateinit var box: LinearLayout
    private var target: LinearLayout? = null // 지금 채우는 카드 (없으면 바탕)
    protected val d by lazy { resources.displayMetrics.density }
    private fun dp(v: Float) = (v * d).toInt()
    private val here get() = target ?: box

    companion object {
        const val BG = "#F3F5F9"
        const val INK = "#1E2433"
        const val SUB = "#5B6475"
        const val BLUE = "#2F6FD8"
        const val GREEN = "#1F7A63"
        const val RED = "#C0392B"
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(20f), dp(16f), dp(48f))
            setBackgroundColor(Color.parseColor(BG))
        }
        setContentView(Bars.wrap(this, ScrollView(this).apply { setBackgroundColor(Color.parseColor(BG)); isFillViewport = true; addView(box) }))
    }

    private fun round(color: String, r: Float = 16f, stroke: String? = null) = GradientDrawable().apply {
        setColor(Color.parseColor(color)); cornerRadius = r * d
        if (stroke != null) setStroke(dp(1f), Color.parseColor(stroke))
    }

    protected fun clear() { box.removeAllViews(); target = null }

    // 맨 위 큰 제목 (+ 작은 설명)
    protected fun title(s: String, sub: String? = null) {
        box.addView(TextView(this).apply {
            text = s; textSize = 26f; setTextColor(Color.parseColor(INK)); typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(4f), dp(4f), dp(4f), dp(if (sub == null) 12f else 4f))
        })
        if (sub != null) box.addView(TextView(this).apply {
            text = sub; textSize = 15f; setTextColor(Color.parseColor(SUB)); setLineSpacing(0f, 1.35f)
            setPadding(dp(4f), 0, dp(4f), dp(14f))
        })
    }

    // 흰 카드 하나: 안에서 부른 h/p/b/input은 이 카드에 들어가요
    protected fun card(accent: String? = null, fill: () -> Unit) {
        val c = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = round(if (accent != null) accent else "#FFFFFF", 18f, if (accent != null) null else "#E3E7EE")
            setPadding(dp(18f), dp(16f), dp(18f), dp(18f))
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(14f) }
            elevation = dp(1f).toFloat()
        }
        box.addView(c)
        val prev = target
        target = c
        try { fill() } finally { target = prev }
    }

    // 소제목 (카드 안에서는 카드 제목)
    protected fun h(s: String) = here.addView(TextView(this).apply {
        text = s; textSize = 18f; setTextColor(Color.parseColor(INK)); typeface = Typeface.DEFAULT_BOLD
        setPadding(0, if (target == null) dp(14f) else 0, 0, dp(8f))
    })

    protected fun p(s: String, color: String = SUB, size: Float = 15f): TextView {
        val t = TextView(this).apply { text = s; textSize = size; setTextColor(Color.parseColor(color)); setPadding(0, 0, 0, dp(8f)); setLineSpacing(0f, 1.35f) }
        here.addView(t); return t
    }

    // 버튼: primary = 파란 꽉 찬 버튼, 아니면 연한 버튼
    protected fun b(s: String, primary: Boolean = false, f: () -> Unit): Button {
        val btn = Button(this).apply {
            text = s; isAllCaps = false; textSize = 16f; typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            stateListAnimator = null; elevation = 0f
            background = if (primary) round(BLUE, 14f) else round("#EAF1FD", 14f)
            setTextColor(Color.parseColor(if (primary) "#FFFFFF" else BLUE))
            minHeight = dp(52f); setPadding(dp(12f), dp(12f), dp(12f), dp(12f))
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(8f) }
            setOnClickListener { f() }
        }
        here.addView(btn); return btn
    }

    protected fun input(hint: String, secret: Boolean = false, value: String = ""): EditText {
        val e = EditText(this).apply {
            this.hint = hint; textSize = 15f; setText(value)
            setTextColor(Color.parseColor(INK)); setHintTextColor(Color.parseColor("#9AA3B2"))
            background = round("#F7F9FC", 12f, "#D5DBE5")
            setPadding(dp(14f), dp(12f), dp(14f), dp(12f))
            inputType = if (secret) InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD else InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(4f); bottomMargin = dp(4f) }
        }
        here.addView(e); return e
    }

    // 작은 안내 띠 (주의·도움말)
    protected fun note(s: String, color: String = "#FFF6E0", ink: String = "#7A5A00") = here.addView(TextView(this).apply {
        text = s; textSize = 13.5f; setTextColor(Color.parseColor(ink)); setLineSpacing(0f, 1.3f)
        background = round(color, 12f); setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6f); bottomMargin = dp(4f) }
    })

    protected fun gap(dp: Int = 12) = here.addView(View(this).apply { layoutParams = LinearLayout.LayoutParams(1, (dp * d).toInt()) })
}
