package com.familylog.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.text.InputType
import android.view.accessibility.AccessibilityManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.ContextCompat
import com.familylog.app.Prefs.lastFix
import com.familylog.app.Prefs.locationOn
import com.familylog.app.Prefs.volConnected
import com.familylog.app.Prefs.volLastKey
import com.familylog.app.Prefs.punchLast

// 앱 설정: 서버 주소, 위치 기록, 볼륨키 출퇴근, 배터리, 위젯
class SettingsActivity : Activity() {
    private lateinit var box: LinearLayout
    private val d by lazy { resources.displayMetrics.density }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((18 * d).toInt(), (22 * d).toInt(), (18 * d).toInt(), (40 * d).toInt())
            setBackgroundColor(Color.WHITE)
        }
        setContentView(Bars.wrap(this, ScrollView(this).apply { addView(box) }))
    }

    override fun onResume() {
        super.onResume()
        draw()
    }

    private fun h(s: String) = box.addView(TextView(this).apply { text = s; textSize = 18f; setTextColor(Color.parseColor("#1F5F4A")); setPadding(0, (18 * d).toInt(), 0, (6 * d).toInt()); paint.isFakeBoldText = true })
    private fun p(s: String, color: String = "#555555") = box.addView(TextView(this).apply { text = s; textSize = 14f; setTextColor(Color.parseColor(color)); setPadding(0, 0, 0, (6 * d).toInt()) })
    private fun b(s: String, f: () -> Unit) = box.addView(Button(this).apply { text = s; isAllCaps = false; textSize = 15f; setOnClickListener { f() } })

    private fun delayLabel(ms: Long) = when { ms <= 0 -> "나가자마자"; ms < 3_600_000 -> "${ms / 60000}분"; else -> "${ms / 3_600_000}시간" }

    private fun row(items: List<Pair<String, String>>, f: (String) -> Unit) {
        val r = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        for ((label, v) in items) r.addView(Button(this).apply {
            text = label; isAllCaps = false; textSize = 13f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { f(v) }
        })
        box.addView(r)
    }

    // 잠금 방식 바꾸기: 지금 잠금이 있으면 먼저 확인 → 새 숫자/패턴 정하기 → 저장
    private var pendingLock: String? = null
    private fun pickLock(m: String) {
        if (m == Lock.BIO && android.os.Build.VERSION.SDK_INT < 28) { Toast.makeText(this, "이 폰은 지문 잠금을 지원하지 않아요", Toast.LENGTH_LONG).show(); return }
        pendingLock = m
        if (Lock.mode(this) != Lock.NONE) startActivityForResult(Intent(this, LockActivity::class.java).putExtra("mode", "verify"), 701)
        else afterVerify()
    }

    private fun afterVerify() {
        when (val m = pendingLock ?: return) {
            Lock.NONE -> { Lock.setMode(this, Lock.NONE); Toast.makeText(this, "앱 잠금을 껐어요", Toast.LENGTH_SHORT).show(); draw() }
            Lock.PATTERN -> startActivityForResult(Intent(this, LockActivity::class.java).putExtra("mode", "setpattern"), 702)
            else -> startActivityForResult(Intent(this, LockActivity::class.java).putExtra("mode", "setpin"), 702).also { pendingLock = m }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        super.onActivityResult(req, res, data)
        if (res != RESULT_OK) { pendingLock = null; return }
        if (req == 701) afterVerify()
        if (req == 702) {
            val m = pendingLock ?: return
            Lock.setMode(this, m); pendingLock = null
            Toast.makeText(this, "앱 잠금: ${Lock.label(this)}", Toast.LENGTH_SHORT).show(); draw()
        }
    }

    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    private fun volumeOn(): Boolean {
        val am = getSystemService(ACCESSIBILITY_SERVICE) as AccessibilityManager
        val list = Settings.Secure.getString(contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: ""
        return am.isEnabled && list.contains("$packageName/") && list.contains("VolumeKeyService")
    }

    @SuppressLint("BatteryLife")
    private fun draw() {
        box.removeAllViews()
        box.addView(TextView(this).apply { text = "우리가족 기록장 앱 설정"; textSize = 22f; setTextColor(Color.parseColor("#222222")); paint.isFakeBoldText = true })
        p("앱 버전 ${BuildConfig.VERSION_NAME}", "#888888")

        val dev = Prefs.device(this)
        h("연결")
        if (dev == null) p("아직 연결 전이에요. 앱 화면에서 로그인하면 자동으로 연결돼요.", "#C0392B")
        else p("✅ ${dev.optString("name").ifBlank { dev.optString("member") }} 님으로 연결됐어요\n위치 서버: ${dev.optString("track")}")

        h("🔤 글자 크기")
        val z = Prefs.textZoom(this)
        p("지금 ${z}%예요. 100%가 크롬에서 보는 것과 같은 크기예요. (휴대폰 글꼴 크기 설정과 상관없이 맞춰요)")
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        for (v in listOf(80, 90, 100, 110, 120)) row.addView(Button(this).apply {
            text = if (v == z) "✓$v" else "$v"
            isAllCaps = false; textSize = 13f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { Prefs.setTextZoom(this@SettingsActivity, v); draw() }
        })
        box.addView(row)

        h("📍 위치 기록 (OwnTracks 대신)")
        val bg = Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
        val fine = has(Manifest.permission.ACCESS_FINE_LOCATION)
        p(
            when {
                !locationOn -> "꺼져 있어요. 켜면 OwnTracks처럼 동선을 서버로 보내요. (2분 또는 30m마다, 가만히 있으면 15분마다)"
                !fine -> "켜져 있지만 위치 권한이 없어요."
                !bg -> "켜져 있지만 '항상 허용'이 아니라서 화면이 꺼지면 멈출 수 있어요."
                else -> "✅ 켜져 있어요. 마지막 위치: ${if (lastFix > 0) java.text.SimpleDateFormat("MM.dd HH:mm", java.util.Locale.KOREA).format(java.util.Date(lastFix)) else "아직 없음"}"
            }
        )
        if (!locationOn) b("위치 기록 켜기") {
            if (!fine) requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 11)
            else { locationOn = true; LocationService.start(this); draw() }
        } else {
            if (!fine) b("위치 권한 허용하기") { requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), 11) }
            else if (!bg) b("'항상 허용'으로 바꾸기") {
                Toast.makeText(this, "권한 → 위치 → '항상 허용'을 골라 주세요", Toast.LENGTH_LONG).show()
                if (Build.VERSION.SDK_INT >= 30) requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 12)
                else requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 12)
            }
            b("위치 기록 끄기") { locationOn = false; LocationService.stop(this); draw() }
        }

        h("🔊 볼륨키 두 번 → 출퇴근 기록")
        p(if (volumeOn()) "✅ 켜져 있어요. 볼륨 키를 위·아래 상관없이 빠르게 두 번 누르면 그 시각이 저장되고, 회사 입·출 시각(위치 기준) 30분 안쪽인 것만 근무 기록에 반영돼요. 회사 근처면 진동·알림으로 알려 줘요. 화면이 켜져 있을 때(잠금화면 포함) 동작해요." else "꺼져 있어요. 아래 버튼 → '설치된 앱'(또는 설치된 서비스) → '기록장 출퇴근' → 켜기")
        val fmt = java.text.SimpleDateFormat("MM.dd HH:mm:ss", java.util.Locale.KOREA)
        p("서비스 연결: ${if (volConnected > 0) fmt.format(java.util.Date(volConnected)) else "아직 없음"} · 마지막으로 볼륨키를 감지한 시각: ${if (volLastKey > 0) fmt.format(java.util.Date(volLastKey)) else "아직 없음"}", "#888888")
        if (!volumeOn()) p("켜는 스위치가 회색으로 눌리지 않으면: 홈 화면에서 앱 아이콘을 길게 눌러 '앱 정보' → 오른쪽 위 ⋮ → '제한된 설정 허용'을 누른 뒤 다시 켜 주세요.", "#C0392B")
        if (dev == null) p("앱 화면에서 한 번 로그인해야 기록할 수 있어요 (위 '연결' 참고).", "#C0392B")
        b(if (volumeOn()) "접근성 설정 열기" else "볼륨키 기능 켜러 가기") { startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)) }
        b("앱 정보 열기 (제한된 설정 허용)") { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
        p("마지막 기록 결과: ${punchLast.ifBlank { "아직 없음" }}", if (punchLast.contains("❌")) "#C0392B" else "#888888")
        b("지금 시각으로 출퇴근 기록 (시험)") { Punch.run(this); box.postDelayed({ draw() }, 4000) }

        h("🔒 앱 잠금")
        p("지금: ${Lock.label(this)}" + (if (Lock.mode(this) != Lock.NONE) " · ${delayLabel(Lock.delayMs(this))} 지나면 잠가요" else "") + "\n앱을 열 때 잠금을 먼저 풀어야 해요. 지문은 숫자 4자리도 함께 정해 둬요(지문이 안 될 때 예비).")
        row(listOf("없음" to Lock.NONE, "숫자 4자리" to Lock.PIN, "패턴" to Lock.PATTERN, "지문" to Lock.BIO)) { m -> pickLock(m) }
        if (Lock.mode(this) != Lock.NONE)
            row(listOf("바로" to "0", "1분" to "60000", "5분" to "300000", "30분" to "1800000")) { v -> Lock.setDelay(this, v.toLong()); draw() }

        h("🔋 배터리")
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        val free = pm.isIgnoringBatteryOptimizations(packageName)
        p(if (free) "✅ 배터리 '제한 없음'이에요. 위치 기록이 끊기지 않아요." else "위치 기록이 끊기지 않게 '제한 없음'으로 바꿔 주세요.")
        if (!free) b("배터리 제한 풀기") {
            runCatching { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) }
        }

        h("🧩 위젯")
        p("바탕화면을 길게 누르고 '위젯' → '우리가족 기록장'에서 원하는 걸 끌어다 놓으세요.\n· 일정 달력 · 근무 달력 · 헬스 달력 (4×3)\n· 오늘 동선 지도 (4×4)\n· 오늘 요약 (2×2): 오늘 근무·걸음·수면·일정\n· 출퇴근 버튼 (1×1): 누르면 바로 입문·출문 기록 — 화면이 꺼져 있어 볼륨키가 안 될 때 편해요\n지금 놓인 위젯: ${LifeWidget.ids(this).size}개")
        b("위젯 지금 새로 그리기") { LifeWidget.updateAll(this); WidgetWork.now(this); Toast.makeText(this, "새로 그리는 중이에요", Toast.LENGTH_SHORT).show() }

        h("🌐 앱 주소")
        val et = EditText(this).apply { setText(Prefs.baseUrl(this@SettingsActivity)); inputType = InputType.TYPE_TEXT_VARIATION_URI; textSize = 14f }
        box.addView(et)
        p("다른 가족·지인이 자기 서버를 쓸 때만 바꿔요.", "#888888")
        b("주소 저장") {
            val v = et.text.toString().trim()
            if (!v.startsWith("https://")) Toast.makeText(this, "https:// 로 시작해야 해요", Toast.LENGTH_SHORT).show()
            else { Prefs.setBaseUrl(this, v); Toast.makeText(this, "저장했어요. 앱을 다시 열어 주세요.", Toast.LENGTH_SHORT).show() }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 11 && has(Manifest.permission.ACCESS_FINE_LOCATION)) {
            locationOn = true
            LocationService.start(this)
        }
        if (requestCode == 12 && has(Manifest.permission.ACCESS_BACKGROUND_LOCATION) && locationOn) LocationService.start(this)
        draw()
    }
}
