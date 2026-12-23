package com.familylog.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

// ✅ 준비 점검: 앱이 뒤에서도 잘 돌도록 필요한 허용을 한 화면에서 차례로 켜요
class ChecklistActivity : FormActivity() {
    private val askPerm = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { draw() }
    private val askHealth = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { draw(); HealthSync.schedule(this) }
    private var healthOk = false

    override fun onResume() {
        super.onResume()
        lifecycleScope.launch { healthOk = runCatching { HealthSync.granted(this@ChecklistActivity) }.getOrDefault(false); draw() }
    }

    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED
    private fun mark(ok: Boolean) = if (ok) "✅" else "⬜"
    private fun open(i: Intent) = runCatching { startActivity(i) }.onFailure { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }
    private fun appInfo() = open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))

    private fun draw() {
        clear()
        title("✅ 준비 점검", "위에서부터 차례로 켜 주세요. 다 켜면 앱을 닫아 둬도 건강·위치가 저절로 기록되고 알림이 와요.")

        card(accent = "#FFF6E0") {
            h("설치 전에 한 것 (확인만)")
            p("· 삼성: 설정 → 보안 및 개인정보 보호 → '보안 위험 자동 차단' 끔 — 켜면 앱 자동 업데이트도 막혀요.\n· Play 스토어 → 프로필 → Play 프로텍트 → ⚙ → '앱 검사' 잠시 끔 (설치 뒤 다시 켜도 돼요).", "#7A5A00", 14f)
        }

        val noti = Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS)
        card {
            h("${mark(noti)} 1. 알림 허용")
            p("일정 알림·업데이트 소식에 필요해요.")
            if (!noti) b("알림 허용하기", primary = true) { askPerm.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) }
        }

        val pm = getSystemService(POWER_SERVICE) as PowerManager
        val batt = pm.isIgnoringBatteryOptimizations(packageName)
        card {
            h("${mark(batt)} 2. 배터리 '제한 없음'")
            p("안 하면 휴대폰이 앱을 재워서 기록이 늦게 들어가요.")
            if (!batt) b("배터리 제한 풀기", primary = true) { open(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName"))) }
            note("삼성은 하나 더: 설정 → 배터리 → 백그라운드 사용 한도 → '사용하지 않는 앱을 절전 상태로'에서 이 앱을 빼 주세요.")
        }

        val inst = Build.VERSION.SDK_INT < 26 || packageManager.canRequestPackageInstalls()
        card {
            h("${mark(inst)} 3. 앱 업데이트 허용")
            p("새 버전을 앱이 직접 설치하려면 '이 출처 허용'이 필요해요.")
            if (!inst) b("이 출처 허용 켜기", primary = true) { open(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
        }

        val sms = has(Manifest.permission.RECEIVE_SMS)
        card {
            if (!BuildConfig.HAS_SMS) {
                h("4. 카드·은행 문자 받기")
                p("지금은 기본판이라 문자 받기가 없어요. 아래 버튼을 누르면 이 앱이 '문자판'으로 스스로 바꿔 설치해요(기록·로그인은 그대로).", SUB, 14f)
                val st = p("", SUB, 13f)
                b("📩  문자 받기 켜기 (문자판으로 바꾸기)", primary = true) {
                    Updater.listener = { j -> runOnUiThread { st.text = runCatching { org.json.JSONObject(j).optString("text") }.getOrDefault("") } }
                    Updater.install(this, BuildConfig.DL_BASE + "FamilyLog-sms.apk")
                }
                note("만약 '악성 앱으로 의심' 창이 뜨면: Play 스토어에서 'Files by Google'(파일 앱)을 받고 → 크롬으로 문자판(FamilyLog-sms.apk)을 받은 뒤 → Files 앱의 다운로드에서 눌러 설치해 주세요.")
            } else {
                h("${mark(sms)} 4. 카드·은행 문자 받기")
                p("고른 카드사·은행 문자만 서버로 보내요. 다른 문자는 휴대폰 밖으로 나가지 않아요.")
                if (!sms) {
                    b("문자 받기 허용", primary = true) { askPerm.launch(arrayOf(Manifest.permission.RECEIVE_SMS)) }
                    if (Build.VERSION.SDK_INT >= 33) {
                        note("'제한된 설정'이라며 안 되면: 아래 버튼 → 오른쪽 위 ⋮ → '제한된 설정 허용' → 다시 위 버튼", "#FDECEC", RED)
                        b("앱 정보 열기 (제한된 설정 허용)") { appInfo() }
                    }
                }
            }
        }

        card {
            h("${mark(healthOk)} 5. 수면·걸음 (헬스 커넥트)")
            if (!HealthSync.available(this)) {
                p("이 휴대폰에 '헬스 커넥트'가 없어요. Play 스토어에서 받으면 쓸 수 있어요(안드로이드 14부터는 기본으로 들어 있어요).")
                b("헬스 커넥트 받기", primary = true) { open(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))) }
            } else {
                p("삼성 헬스·갤럭시 워치·핏빗·가민 등은 그 앱 설정에서 '헬스 커넥트에 데이터 보내기'를 먼저 켜 주세요.")
                if (!healthOk) b("헬스 커넥트 읽기 허용", primary = true) { askHealth.launch(HealthSync.PERMS) }
                else b("지금 한 번 보내 보기") { lifecycleScope.launch { val r = runCatching { HealthSync.syncOnce(this@ChecklistActivity) }.getOrElse { it.message ?: "실패" }; Toast.makeText(this@ChecklistActivity, r, Toast.LENGTH_LONG).show() } }
            }
        }

        if (Build.VERSION.SDK_INT >= 30) {
            val keep = runCatching { packageManager.isAutoRevokeWhitelisted }.getOrDefault(false)
            card {
                h("${mark(keep)} 6. 권한 자동 삭제 끄기")
                p("몇 달 안 열면 휴대폰이 권한을 빼앗아 가는 것을 막아요.")
                if (!keep) b("'사용하지 않는 앱 권한 삭제' 끄기", primary = true) { open(Intent(Intent.ACTION_AUTO_REVOKE_PERMISSIONS, Uri.parse("package:$packageName"))) }
            }
        }

        val loc = has(Manifest.permission.ACCESS_FINE_LOCATION)
        card {
            h("${mark(loc)} 7. 위치 (선택)")
            p("동선 지도·출퇴근 자동 기록을 쓸 때만 켜요.")
            if (!loc) b("위치 허용") { askPerm.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
        }

        b("다 했어요", primary = true) { finish() }
    }
}
