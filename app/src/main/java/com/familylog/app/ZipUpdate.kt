package com.familylog.app

import android.content.Context
import android.webkit.CookieManager
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream
import kotlin.concurrent.thread

// 서버 업데이트 zip을 휴대폰 앱이 뒤에서 처리해요: 풀기 → R2에 올리기 → 서버 배포.
// 앱 창을 닫거나 다른 앱으로 가도 끝까지 하고, 알림줄로 진행과 결과를 알려 줘요.
object ZipUpdate {
    @Volatile var running = false
    private val VER = Regex("VERSION\\s*=\\s*[\"'](20\\d\\d\\.\\d\\d\\.\\d\\d-[a-z]+)[\"']")

    fun start(c: Context, zip: File, origin: String): Boolean {
        if (running) return false
        running = true
        val app = c.applicationContext
        val cookie = CookieManager.getInstance().getCookie(origin) ?: ""
        BusyService.update(app, "서버 업데이트 준비 중…", -1, 0)
        thread {
            var result = ""
            try {
                result = run(app, zip, origin, cookie)
            } catch (e: Exception) {
                result = "❌ 서버 업데이트를 못 했어요: ${e.message}"
            } finally {
                running = false
                runCatching { zip.delete() }
                BusyService.finish(app, null)
                Notify.punch(app, if (result.startsWith("❌")) "서버 업데이트 실패" else "서버 업데이트 완료", result)
            }
        }
        return true
    }

    private fun req(url: String, method: String, cookie: String, body: ByteArray? = null, type: String? = null): Pair<Int, String> {
        val con = URL(url).openConnection() as HttpURLConnection
        con.requestMethod = method
        con.connectTimeout = 20000; con.readTimeout = 90000
        if (cookie.isNotBlank()) con.setRequestProperty("Cookie", cookie)
        con.setRequestProperty("Accept", "application/json")
        if (body != null) {
            con.doOutput = true
            con.setRequestProperty("Content-Type", type ?: "application/octet-stream")
            con.setFixedLengthStreamingMode(body.size)
            con.outputStream.use { it.write(body) }
        }
        val code = con.responseCode
        val text = runCatching { (if (code < 400) con.inputStream else con.errorStream)?.bufferedReader()?.readText() ?: "" }.getOrDefault("")
        con.disconnect()
        return code to text
    }

    private fun err(t: String) = runCatching { org.json.JSONObject(t).optString("error") }.getOrNull()?.takeIf { it.isNotBlank() } ?: t.take(120)

    private fun run(c: Context, zip: File, origin: String, cookie: String): String {
        // 1) 풀기
        val files = mutableListOf<Pair<String, ByteArray>>()
        ZipInputStream(zip.inputStream()).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                if (e.isDirectory) continue
                val name = e.name.substringAfterLast('/')
                if (name.isBlank()) continue
                val out = ByteArrayOutputStream(); z.copyTo(out)
                files += name to out.toByteArray()
            }
        }
        if (files.isEmpty()) throw Exception("zip 안에 파일이 없어요")
        fun ver(n: String) = files.firstOrNull { it.first == n }?.let { VER.find(String(it.second, 0, minOf(it.second.size, 120_000)))?.groupValues?.get(1) }
        val apiVer = ver("worker.js"); val trackVer = ver("track-worker.js")
        // 2) R2에 올리기
        files.forEachIndexed { i, (name, data) ->
            BusyService.update(c, "업데이트 파일 올리는 중 ${i + 1}/${files.size} · $name", i, files.size)
            var r = req("$origin/api/admin/r2file?name=${java.net.URLEncoder.encode(name, "UTF-8")}", "PUT", cookie, data)
            if (r.first >= 500 || r.first == -1) r = req("$origin/api/admin/r2file?name=${java.net.URLEncoder.encode(name, "UTF-8")}", "PUT", cookie, data)
            if (r.first == 401 || r.first == 403) throw Exception("로그인이 만료됐어요. 앱을 열어 다시 로그인한 뒤 해 주세요")
            if (r.first !in 200..299) throw Exception("$name 올리기 실패 (${r.first}) ${err(r.second)}")
        }
        // 3) 위치 서버: 버전이 바뀌었을 때만 배포
        val done = mutableListOf("파일 ${files.size}개 올림")
        if (trackVer != null) {
            val track = origin.replace(Regex("-api(?=[.-])"), "-track")
            val now = runCatching { org.json.JSONObject(req("$track/version", "GET", "").second).optString("version") }.getOrDefault("")
            if (now != trackVer) {
                BusyService.update(c, "위치 서버 $trackVer 배포 중…", -1, 0)
                val r = req("$origin/api/admin/deploy", "POST", cookie, "{\"target\":\"track\"}".toByteArray(), "application/json")
                if (r.first !in 200..299) throw Exception("위치 서버 배포 실패 (${r.first}) ${err(r.second)}")
                done += "위치 서버 $trackVer"
            }
        }
        // 4) 메인 서버 배포
        if (apiVer != null) {
            val now = runCatching { org.json.JSONObject(req("$origin/api/admin/deploy/auto", "GET", cookie).second).optString("running") }.getOrDefault("")
            if (now != apiVer) {
                BusyService.update(c, "서버 $apiVer 배포 중…", -1, 0)
                val r = req("$origin/api/admin/deploy", "POST", cookie, "{\"target\":\"api\"}".toByteArray(), "application/json")
                if (r.first !in 200..299) throw Exception("서버 배포 실패 (${r.first}) ${err(r.second)}")
                done += "서버 $apiVer"
            }
        }
        return "✅ " + done.joinToString(" · ")
    }
}
