package com.familylog.app

import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.GridLayout
import android.widget.LinearLayout
import android.widget.TextView

// 잠금 화면. mode: unlock(앱 열 때) / verify(설정 바꾸기 전 확인) / setpin / setpattern
class LockActivity : Activity() {
    private lateinit var box: LinearLayout
    private lateinit var title: TextView
    private lateinit var sub: TextView
    private lateinit var dots: TextView
    private var mode = "unlock"
    private var entry = ""
    private var first: String? = null
    private var fails = 0
    private var waitUntil = 0L
    private val d by lazy { resources.displayMetrics.density }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE) // 잠금 화면·최근 앱 미리보기에 내용이 안 보이게
        mode = intent.getStringExtra("mode") ?: "unlock"
        if (mode == "unlock") Lock.showing = true
        box = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setPadding((24 * d).toInt(), (24 * d).toInt(), (24 * d).toInt(), (24 * d).toInt()) }
        title = TextView(this).apply { textSize = 21f; setTextColor(Color.parseColor("#1F2A25")); paint.isFakeBoldText = true; gravity = Gravity.CENTER; setPadding(0, (14 * d).toInt(), 0, 0) }
        sub = TextView(this).apply { textSize = 14f; setTextColor(Color.parseColor("#6B756F")); gravity = Gravity.CENTER; setPadding(0, (6 * d).toInt(), 0, (22 * d).toInt()) }
        dots = TextView(this) // (안 씀: 점은 dotRow로 그려요)
        // 앱 아이콘을 동그란 틀에
        box.addView(android.widget.ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher)
            layoutParams = LinearLayout.LayoutParams((76 * d).toInt(), (76 * d).toInt())
        })
        box.addView(title, wrap()); box.addView(sub, wrap())
        val scroll = android.widget.ScrollView(this).apply { isFillViewport = true; setBackgroundColor(Color.parseColor("#F5F6F2")); addView(box) }
        setContentView(Bars.wrap(this, scroll))
        start()
    }

    private val kind: String get() = when (mode) {
        "setpin" -> Lock.PIN; "setpattern" -> Lock.PATTERN
        else -> if (Lock.mode(this) == Lock.PATTERN) Lock.PATTERN else Lock.PIN
    }

    private fun start() {
        while (box.childCount > 3) box.removeViewAt(3)
        when (mode) {
            "setpin" -> { title.text = "숫자 4자리 정하기"; sub.text = if (first == null) "새 숫자 4자리를 눌러 주세요" else "한 번 더 눌러 주세요" }
            "setpattern" -> { title.text = "패턴 정하기"; sub.text = if (first == null) "점 4개 이상을 이어 주세요" else "한 번 더 그려 주세요" }
            "verify" -> { title.text = "지금 잠금 확인"; sub.text = "설정을 바꾸려면 먼저 잠금을 풀어 주세요" }
            else -> { title.text = "우리가족 기록장"; sub.text = if (kind == Lock.PATTERN) "패턴을 그려 주세요" else "숫자 4자리를 눌러 주세요" }
        }
        if (kind == Lock.PATTERN) patternUi() else pinUi()
        if (mode != "setpin" && mode != "setpattern" && Lock.mode(this) == Lock.BIO) bio()
    }

    private fun wrap() = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { gravity = Gravity.CENTER_HORIZONTAL }

    private fun round(fill: String, stroke: String? = null, r: Float = 999f) = android.graphics.drawable.GradientDrawable().apply {
        setColor(Color.parseColor(fill)); cornerRadius = r * d
        if (stroke != null) setStroke((1.5f * d).toInt(), Color.parseColor(stroke))
    }

    private var dotRow: LinearLayout? = null
    private var pad: View? = null

    private fun pinUi() {
        entry = ""
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER }
        repeat(4) {
            row.addView(View(this).apply {
                layoutParams = LinearLayout.LayoutParams((16 * d).toInt(), (16 * d).toInt()).apply { setMargins((11 * d).toInt(), 0, (11 * d).toInt(), 0) }
            })
        }
        dotRow = row
        box.addView(row, wrap()); showDots()
        val g = GridLayout(this).apply { columnCount = 3; setPadding(0, (30 * d).toInt(), 0, 0) }
        val bioKey = Lock.mode(this) == Lock.BIO && mode != "setpin"
        val keys = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", if (bioKey) "👆" else "", "0", "⌫")
        for (k in keys) g.addView(TextView(this).apply {
            text = k; gravity = Gravity.CENTER
            textSize = if (k == "⌫" || k == "👆") 22f else 28f
            setTextColor(Color.parseColor("#1F2A25"))
            if (k.isNotEmpty() && k != "⌫" && k != "👆") background = round("#FFFFFF", "#DCE3DF")
            visibility = if (k.isEmpty()) View.INVISIBLE else View.VISIBLE
            isClickable = k.isNotEmpty()
            layoutParams = GridLayout.LayoutParams().apply { width = (74 * d).toInt(); height = (74 * d).toInt(); setMargins((10 * d).toInt(), (8 * d).toInt(), (10 * d).toInt(), (8 * d).toInt()) }
            setOnClickListener { key(if (k == "👆") "지문" else k) }
        })
        pad = g
        box.addView(g, wrap())
    }

    private fun patternUi() {
        val pv = PatternView(this).apply { layoutParams = LinearLayout.LayoutParams((280 * d).toInt(), (280 * d).toInt()).apply { gravity = Gravity.CENTER_HORIZONTAL } }
        pv.onDone = { p -> submit(p) { ok -> if (!ok) pv.clear(true) else pv.clear() } }
        box.addView(pv)
    }

    private fun showDots() {
        val r = dotRow ?: return
        for (i in 0 until r.childCount) r.getChildAt(i).background = if (i < entry.length) round("#1F5F4A") else round("#FFFFFF", "#9FB2A8")
    }

    // 지문 창이 떠 있는 동안은 숫자 자판을 숨겨요
    private fun keypad(show: Boolean) {
        val v = if (show) View.VISIBLE else View.INVISIBLE
        pad?.visibility = v; dotRow?.visibility = v
    }

    private fun key(k: String) {
        when (k) {
            "⌫" -> entry = entry.dropLast(1)
            "지문" -> { bio(); return }
            else -> if (entry.length < 4) entry += k
        }
        showDots()
        if (entry.length == 4) submit(entry) { ok -> entry = ""; box.postDelayed({ showDots() }, if (ok) 0 else 250) }
    }

    private fun submit(v: String, after: (Boolean) -> Unit) {
        val now = System.currentTimeMillis()
        if (now < waitUntil) { sub.text = "잠시 뒤에 다시 해 주세요 (${(waitUntil - now) / 1000 + 1}초)"; after(false); return }
        when (mode) {
            "setpin", "setpattern" -> {
                if (mode == "setpattern" && v.split("-").size < 4) { sub.text = "점을 4개 이상 이어 주세요"; after(false); return }
                if (first == null) { first = v; after(true); start(); return }
                if (first != v) { first = null; sub.text = "처음과 달라요. 처음부터 다시 해 주세요"; after(false); box.postDelayed({ start() }, 900); return }
                if (mode == "setpin") Lock.setPin(this, v) else Lock.setPattern(this, v)
                after(true); done()
            }
            else -> {
                val ok = if (kind == Lock.PATTERN) Lock.checkPattern(this, v) else Lock.checkPin(this, v)
                if (ok) { after(true); done(); return }
                fails++
                if (fails >= 5) { waitUntil = now + 30_000L * (fails - 4); sub.text = "5번 넘게 틀렸어요. 30초 뒤에 다시 해 주세요" } else sub.text = "틀렸어요 (${fails}번)"
                after(false)
            }
        }
    }

    private fun bio() {
        if (Build.VERSION.SDK_INT < 28) { keypad(true); sub.text = "이 폰은 지문 잠금을 지원하지 않아요. 숫자 4자리를 눌러 주세요"; return }
        keypad(false)
        sub.text = "지문을 대 주세요"
        runCatching {
            val p = android.hardware.biometrics.BiometricPrompt.Builder(this)
                .setTitle("우리가족 기록장")
                .setSubtitle("지문(생체 인증)으로 열기")
                .setNegativeButton("숫자 4자리로", mainExecutor) { _, _ -> keypad(true); sub.text = "숫자 4자리를 눌러 주세요" }
                .build()
            p.authenticate(CancellationSignal(), mainExecutor, object : android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(r: android.hardware.biometrics.BiometricPrompt.AuthenticationResult?) { done() }
                override fun onAuthenticationError(code: Int, msg: CharSequence?) { keypad(true); sub.text = "${msg ?: "지문을 쓸 수 없어요"}\n숫자 4자리를 누르거나 👆를 눌러 다시 해 주세요" }
            })
        }.onFailure { keypad(true); sub.text = "지문을 쓸 수 없어요. 숫자 4자리를 눌러 주세요" }
    }

    private fun done() {
        if (mode == "unlock" || mode == "verify") Lock.unlockedAt = System.currentTimeMillis()
        Lock.backgroundAt = 0L
        Lock.showing = false
        setResult(RESULT_OK)
        finish()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (mode == "unlock") moveTaskToBack(true) // 잠금 화면에서 뒤로 가면 앱 내용이 아니라 홈으로
        else { setResult(RESULT_CANCELED); finish() }
    }

    override fun onDestroy() {
        if (mode == "unlock") Lock.showing = false
        super.onDestroy()
    }
}
