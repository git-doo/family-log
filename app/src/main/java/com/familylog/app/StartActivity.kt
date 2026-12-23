package com.familylog.app

import android.content.ClipboardManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.Toast
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

// 처음 여는 화면: 서버 주소가 아직 없을 때
//  · 가족에게 초대받았어요 → 초대 QR 찍기 / 초대 링크 붙여넣기
//  · 우리 집 서버를 새로 만들어요 (관리자) → 설치 도우미
//  · 관리자인데 폰을 바꿨어요 → 복구 코드
class StartActivity : FormActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        draw()
    }

    private fun draw() {
        clear()
        title("우리가족 기록장", "가족 일정·가계부·사진·건강을 한곳에. 기록은 우리 집 서버(내 Cloudflare 무료 계정)에만 저장돼요.")
        card {
            h("👪 가족에게 초대받았어요")
            p("관리자 폰의 ⚙ 설정 → 🔐 로그인·기기 → 초대 QR을 찍거나, 카톡으로 받은 초대 링크를 붙여 넣으세요.")
            b("📷  초대 QR 찍기", primary = true) { startActivityForResultCompat() }
            b("🔗  복사한 초대 링크 붙여넣기") { pasteLink() }
        }
        card {
            h("🆕 우리 집 서버를 처음 만들어요")
            p("관리자 한 명만 하면 돼요. Cloudflare 무료 계정과 API 토큰만 있으면 앱이 서버를 대신 만들어 줘요. (처음 한 번, 10분쯤)")
            b("서버 만들기 시작", primary = true) { startActivity(Intent(this, InstallActivity::class.java)) }
            b("✅  준비 점검 (알림·배터리·권한)") { startActivity(Intent(this, ChecklistActivity::class.java)) }
        }
        card {
            h("🔑 관리자인데 폰을 바꿨어요")
            p("서버 주소를 넣으면 '복구 코드' 화면이 열려요.")
            val addr = input("family-log-api.내이름.workers.dev")
            b("복구 코드로 들어가기") {
                val base = baseOf(addr.text.toString())
                if (base == null) toast("서버 주소를 확인해 주세요") else open(base, "/recover")
            }
        }
    }

    // zxing 스캐너는 ComponentActivity가 아니어도 쓸 수 있는 Intent 방식으로 열어요
    private fun startActivityForResultCompat() {
        val o = ScanOptions().setDesiredBarcodeFormats(ScanOptions.QR_CODE).setPrompt("초대 QR을 네모 안에 맞춰 주세요").setBeepEnabled(false).setOrientationLocked(false)
        @Suppress("DEPRECATION")
        startActivityForResult(ScanContract().createIntent(this, o), 41)
    }

    @Deprecated("Activity 기본 방식")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 41) return
        val r = ScanContract().parseResult(resultCode, data)
        val text = r.contents ?: return
        useInvite(text)
    }

    private fun pasteLink() {
        val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
        val t = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString() ?: ""
        if (t.isBlank()) { toast("먼저 카톡에서 초대 링크를 길게 눌러 복사해 주세요"); return }
        useInvite(t)
    }

    private fun useInvite(text: String) {
        val m = Regex("https://[^\\s]+/join\\?t=[\\w-]+").find(text)
        if (m == null) { toast("초대 QR·링크가 아니에요. 관리자에게 새 초대를 받아 주세요"); return }
        val u = Uri.parse(m.value)
        val base = "https://${u.host}"
        open(base, "/join?t=${u.getQueryParameter("t")}")
    }

    private fun open(base: String, path: String) {
        Prefs.setBaseUrl(this, base)
        startActivity(Intent(this, MainActivity::class.java).putExtra("path", path).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP))
        finish()
    }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    companion object {
        fun baseOf(s: String): String? {
            val t = s.trim()
            val u = runCatching { Uri.parse(if (t.startsWith("http")) t else "https://$t") }.getOrNull() ?: return null
            val host = u.host ?: return null
            if (!host.contains('.')) return null
            return "https://$host"
        }
    }
}
