package com.familylog.app

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

// 서버 만들기 도우미: ① Cloudflare 가입·R2 켜기 안내 → ② API 토큰 붙여넣기 → ③ 계정·주소 고르기 → ④ 자동 설치 → ⑤ 관리자 등록
class InstallActivity : FormActivity() {
    private var inst: Installer? = null
    private var log: TextView? = null
    private var busy = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        intro()
    }

    private fun web(u: String) = runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(u))) }

    private fun intro() {
        clear()
        title("서버 만들기", "우리 집 기록은 내 Cloudflare 계정(무료)에만 저장돼요. 아래 1~3을 한 번만 하면 나머지는 앱이 해요.")
        card {
            h("1️⃣  Cloudflare 가입")
            p("이메일로 가입하고 메일 인증까지 해 주세요. 이미 있으면 넘어가요.")
            b("가입 화면 열기") { web("https://dash.cloudflare.com/sign-up") }
        }
        card {
            h("2️⃣  R2(사진 창고) 켜기")
            p("대시보드 왼쪽 메뉴 → R2 객체 저장소 → 무료 플랜 '구매'.")
            note("카드 등록을 물을 수 있지만, 무료 한도(10GB) 안에서는 돈이 나가지 않아요.")
            b("R2 화면 열기") { web("https://dash.cloudflare.com/?to=/:account/r2/overview") }
        }
        card {
            h("3️⃣  API 토큰 만들기")
            p("오른쪽 위 사람 모양 → 내 프로필 → API 토큰 → 토큰 생성 → '사용자 지정 토큰 만들기'.")
            note("권한 4줄 (모두 '계정'):\n · Workers 스크립트 — 편집\n · D1 — 편집\n · Workers R2 저장소 — 편집\n · 계정 설정 — 읽기", "#EAF1FD", "#1E4FA3")
            p("'요약으로 계속' → '토큰 생성' → 나온 토큰을 복사하세요.")
            b("API 토큰 화면 열기") { web("https://dash.cloudflare.com/profile/api-tokens") }
        }
        card {
            h("4️⃣  토큰 붙여넣기")
            val tok = input("여기에 API 토큰 붙여넣기", secret = true)
            p("토큰은 서버 업데이트·키 저장에만 쓰려고 내 서버의 비밀값으로 보관해요.", "#8A93A3", 13f)
            b("다음", primary = true) {
                val t = tok.text.toString().trim()
                if (t.length < 20) { toast("토큰을 붙여 넣어 주세요"); return@b }
                checkToken(t)
            }
        }
    }

    private fun checkToken(t: String) {
        if (busy) return
        busy = true
        val i = Installer(t) { s -> runOnUiThread { log?.text = s } }
        clear(); title("확인 중…"); log = p("토큰 확인 중…")
        thread {
            try {
                i.verify()
                val acc = i.accounts()
                if (acc.isEmpty()) throw Installer.CfError("계정을 찾지 못했어요. 토큰 권한에 '계정 설정 — 읽기'가 있는지 확인해 주세요")
                runOnUiThread { busy = false; inst = i; chooseAccount(acc) }
            } catch (e: Exception) {
                runOnUiThread { busy = false; fail("토큰을 쓸 수 없어요: ${e.message}\n\n토큰을 다시 복사했는지, 권한 4줄이 맞는지 확인해 주세요.") { intro() } }
            }
        }
    }

    private fun chooseAccount(acc: List<Pair<String, String>>) {
        if (acc.size == 1) { inst!!.account = acc[0].first; askSub(); return }
        clear(); title("계정 고르기")
        for ((id, name) in acc) b(name.ifBlank { id }) { inst!!.account = id; askSub() }
    }

    private fun askSub(wanted: String? = null) {
        val i = inst ?: return
        clear(); title("주소 확인"); log = p("workers.dev 주소 확인 중…")
        thread {
            try {
                i.ensureSubdomain(wanted)
                runOnUiThread { confirm() }
            } catch (e: Installer.CfError) {
                runOnUiThread {
                    if (e.message == "NEED_SUBDOMAIN" || wanted != null) {
                        clear(); title("내 주소 이름 정하기")
                        p("앱 주소의 가운데 이름이에요. 영어 소문자·숫자·- 만, 3글자 이상.\n예) kimfamily → family-log-api.kimfamily.workers.dev")
                        if (wanted != null) p("❌ '${wanted}'은(는) 쓸 수 없어요 (${e.message}). 다른 이름으로 해 주세요.", "#C0392B")
                        val nm = input("예: kimfamily")
                        b("이 이름으로 정하기", primary = true) { askSub(nm.text.toString()) }
                    } else fail("주소를 확인하지 못했어요: ${e.message}") { intro() }
                }
            } catch (e: Exception) { runOnUiThread { fail("주소를 확인하지 못했어요: ${e.message}") { intro() } } }
        }
    }

    private fun confirm() {
        val i = inst ?: return
        clear(); title("이대로 만들까요?")
        p("앱 주소: ${i.apiUrl}")
        p("만드는 것: 데이터베이스(D1) 1개, 사진 창고(R2) 1개, Worker 2개(family-log-api, family-log-track). 모두 무료 한도 안이에요.")
        p("이미 같은 이름이 있으면 그대로 써요(기록이 지워지지 않아요).", "#888888", 13f)
        b("만들기 시작", primary = true) { run() }
    }

    private fun run() {
        val i = inst ?: return
        if (busy) return
        busy = true
        clear(); title("만드는 중…"); log = p("시작해요")
        p("화면을 끄거나 다른 앱으로 가지 말고 잠시 기다려 주세요 (1~3분).", "#888888", 13f)
        thread {
            try {
                i.runAll()
                waitUp(i.apiUrl)
                runOnUiThread { busy = false; done(i) }
            } catch (e: Installer.CfError) {
                runOnUiThread {
                    busy = false
                    if (e.message == "R2_DISABLED") fail("R2(사진 창고)가 아직 꺼져 있어요. 대시보드 → R2 → 무료 플랜 '구매'를 먼저 해 주세요. 한 뒤 [다시 하기]를 누르면 이어서 해요.") { run() }
                    else fail("멈췄어요: ${e.message}\n\n[다시 하기]를 누르면 처음부터 다시 해요(이미 만든 것은 그대로 써요).") { run() }
                }
            } catch (e: Exception) {
                runOnUiThread { busy = false; fail("멈췄어요: ${e.message}") { run() } }
            }
        }
    }

    // 새 workers.dev 주소는 켜지는 데 몇십 초 걸릴 수 있어요
    private fun waitUp(base: String) {
        for (k in 0 until 30) {
            val ok = runCatching {
                val c = URL("$base/").openConnection() as HttpURLConnection
                c.connectTimeout = 8000; c.readTimeout = 8000
                val code = c.responseCode
                val text = (if (code >= 400) c.errorStream else c.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
                c.disconnect(); text.contains("기록장")
            }.getOrDefault(false)
            if (ok) return
            runOnUiThread { log?.text = "서버가 켜지기를 기다리는 중… (${k + 1})" }
            Thread.sleep(4000)
        }
    }

    private fun done(i: Installer) {
        Prefs.setBaseUrl(this, i.apiUrl)
        clear(); title("🎉 서버를 만들었어요")
        p("이제 관리자(나)를 등록해요. 다음 화면에서 이름을 넣으면 '관리자 복구 코드'가 나와요 — 꼭 사진을 찍거나 적어 두세요.")
        p("앱 주소: ${i.apiUrl}", "#1F5F4A")
        b("관리자 등록하러 가기", primary = true) {
            startActivity(Intent(this, MainActivity::class.java).putExtra("path", "/setup?t=${i.setupToken}").addFlags(Intent.FLAG_ACTIVITY_CLEAR_TASK or Intent.FLAG_ACTIVITY_NEW_TASK))
            finish()
        }
    }

    private fun fail(msg: String, retry: () -> Unit) {
        clear(); title("문제가 생겼어요")
        p(msg, "#C0392B")
        b("다시 하기", primary = true) { retry() }
        b("처음으로") { intro() }
    }

    private fun toast(s: String) = Toast.makeText(this, s, Toast.LENGTH_LONG).show()

    override fun onBackPressed() {
        if (busy) { toast("만드는 중이에요. 잠시만 기다려 주세요"); return }
        @Suppress("DEPRECATION") super.onBackPressed()
    }
}
