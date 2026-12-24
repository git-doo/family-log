package com.familylog.app

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.SecureRandom
import java.util.zip.ZipInputStream

// Cloudflare에 우리 집 서버를 만들어 주는 일꾼 (API 토큰으로)
//  1) 토큰 확인 → 2) 계정 → 3) workers.dev 주소 → 4) D1 데이터베이스 → 5) R2 사진 창고
//  6) GitHub 최신 서버 파일 받기 → 7) 화면 파일을 R2에 올리기 → 8) Worker 2개 올리기(연결·비밀값·예약 작업)
class Installer(private val token: String, private val say: (String) -> Unit) {
    class CfError(msg: String, val code: Int = 0) : Exception(msg)

    var account = ""
    var subdomain = ""
    var dbId = ""
    val dbName = "family-log"
    val bucket = "family-log-media"
    val apiName = "family-log-api"
    val trackName = "family-log-track"
    val setupToken: String = randomToken()

    private fun cf(path: String, method: String = "GET", body: ByteArray? = null, type: String = "application/json"): Any? {
        val con = URL("https://api.cloudflare.com/client/v4$path").openConnection() as HttpURLConnection
        try {
            con.requestMethod = method
            con.connectTimeout = 20000; con.readTimeout = 90000
            con.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) { con.doOutput = true; con.setRequestProperty("Content-Type", type); con.outputStream.use { it.write(body) } }
            val code = con.responseCode
            val text = (if (code >= 400) con.errorStream else con.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val j = runCatching { JSONObject(text) }.getOrNull()
            if (code >= 400 || (j != null && !j.optBoolean("success", true))) {
                val errs = j?.optJSONArray("errors")
                val first = errs?.optJSONObject(0)
                throw CfError(first?.let { "${it.optInt("code")} ${it.optString("message")}" } ?: "HTTP $code", first?.optInt("code") ?: code)
            }
            return j?.opt("result")
        } finally { con.disconnect() }
    }

    fun verify() {
        say("토큰 확인 중…")
        val r = cf("/user/tokens/verify") as? JSONObject
        if (r?.optString("status") != "active") throw CfError("토큰이 사용 중 상태가 아니에요")
    }

    fun accounts(): List<Pair<String, String>> {
        val arr = cf("/accounts") as? JSONArray ?: JSONArray()
        return (0 until arr.length()).map { arr.getJSONObject(it).let { a -> a.getString("id") to a.optString("name") } }
    }

    // workers.dev 주소: 이미 있으면 그대로, 없으면 원하는 이름으로 만들어요
    fun ensureSubdomain(wanted: String?): String {
        say("workers.dev 주소 확인 중…")
        try {
            val r = cf("/accounts/$account/workers/subdomain") as? JSONObject
            val s = r?.optString("subdomain").orEmpty()
            if (s.isNotBlank()) { subdomain = s; return s }
        } catch (e: CfError) { if (e.code != 10007 && e.code != 404) throw e }
        val name = (wanted ?: "").lowercase().replace(Regex("[^a-z0-9-]"), "").trim('-')
        if (name.length < 3) throw CfError("NEED_SUBDOMAIN")
        val r = cf("/accounts/$account/workers/subdomain", "PUT", JSONObject().put("subdomain", name).toString().toByteArray()) as? JSONObject
        subdomain = r?.optString("subdomain")?.takeIf { it.isNotBlank() } ?: name
        return subdomain
    }

    fun ensureD1() {
        say("데이터베이스(D1) 만드는 중…")
        val list = cf("/accounts/$account/d1/database?name=${enc(dbName)}") as? JSONArray
        if (list != null) for (i in 0 until list.length()) {
            val o = list.getJSONObject(i)
            if (o.optString("name") == dbName) { dbId = o.optString("uuid"); return }
        }
        val r = cf("/accounts/$account/d1/database", "POST", JSONObject().put("name", dbName).toString().toByteArray()) as JSONObject
        dbId = r.optString("uuid")
    }

    fun ensureR2() {
        say("사진 창고(R2) 만드는 중…")
        try {
            cf("/accounts/$account/r2/buckets/$bucket"); return
        } catch (e: CfError) {
            if (e.code == 10042) throw CfError("R2_DISABLED")
            if (e.code != 10006 && e.code != 404) { /* 없으면 아래에서 만들어요 */ }
        }
        try {
            cf("/accounts/$account/r2/buckets", "POST", JSONObject().put("name", bucket).toString().toByteArray())
        } catch (e: CfError) {
            if (e.code == 10042) throw CfError("R2_DISABLED")
            if (e.code != 10004) throw e // 10004 = 이미 있음
        }
    }

    // 최신 배포본 server.zip → 이름: 내용
    fun download(): Map<String, ByteArray> {
        say("최신 서버 파일 받는 중…")
        val url = "${BuildConfig.DL_BASE}server.zip"
        val con = URL(url).openConnection() as HttpURLConnection
        con.instanceFollowRedirects = true
        con.connectTimeout = 20000; con.readTimeout = 120000
        if (con.responseCode != 200) throw CfError("서버 파일을 받지 못했어요 (HTTP ${con.responseCode})")
        val out = LinkedHashMap<String, ByteArray>()
        ZipInputStream(con.inputStream).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                if (e.isDirectory) continue
                val name = e.name.substringAfterLast('/')
                val buf = ByteArrayOutputStream(); z.copyTo(buf); out[name] = buf.toByteArray()
            }
        }
        if (!out.containsKey("worker.js") || !out.containsKey("track-worker.js")) throw CfError("서버 파일이 이상해요 (worker.js 없음)")
        return out
    }

    fun uploadStatic(files: Map<String, ByteArray>) {
        val list = files.filterKeys { it != "worker.js" && it != "track-worker.js" && !it.endsWith(".md") }
        var i = 0
        for ((name, bytes) in list) {
            i++
            say("화면 파일 올리는 중 $i/${list.size} ($name)")
            cf("/accounts/$account/r2/buckets/$bucket/objects/${enc(name)}", "PUT", bytes, typeOf(name))
        }
    }

    fun uploadWorker(name: String, code: ByteArray, bindings: JSONArray) {
        say("$name 올리는 중…")
        val meta = JSONObject()
            .put("main_module", "worker.js")
            .put("compatibility_date", "2024-09-23")
            .put("bindings", bindings)
        val boundary = "----familylog" + System.nanoTime()
        val body = ByteArrayOutputStream()
        fun part(field: String, file: String?, type: String, data: ByteArray) {
            body.write("--$boundary\r\nContent-Disposition: form-data; name=\"$field\"${if (file != null) "; filename=\"$file\"" else ""}\r\nContent-Type: $type\r\n\r\n".toByteArray())
            body.write(data); body.write("\r\n".toByteArray())
        }
        part("metadata", null, "application/json", meta.toString().toByteArray())
        part("worker.js", "worker.js", "application/javascript+module", code)
        body.write("--$boundary--\r\n".toByteArray())
        cf("/accounts/$account/workers/scripts/$name", "PUT", body.toByteArray(), "multipart/form-data; boundary=$boundary")
        // workers.dev 주소 켜기
        val on = JSONObject().put("enabled", true).put("previews_enabled", false).toString().toByteArray()
        runCatching { cf("/accounts/$account/workers/scripts/$name/subdomain", "POST", on) }
            .recoverCatching { cf("/accounts/$account/workers/services/$name/environments/production/subdomain", "POST", JSONObject().put("enabled", true).toString().toByteArray()) }
    }

    fun schedules(name: String, crons: List<String>) {
        say("예약 작업(알림·백업) 켜는 중…")
        val arr = JSONArray(); crons.forEach { arr.put(JSONObject().put("cron", it)) }
        cf("/accounts/$account/workers/scripts/$name/schedules", "PUT", arr.toString().toByteArray())
    }

    fun apiBindings(): JSONArray = JSONArray()
        .put(JSONObject().put("type", "d1").put("name", "DB").put("id", dbId))
        .put(JSONObject().put("type", "r2_bucket").put("name", "MEDIA").put("bucket_name", bucket))
        .put(JSONObject().put("type", "ai").put("name", "AI"))
        .put(JSONObject().put("type", "secret_text").put("name", "SETUP_TOKEN").put("text", setupToken))
        .put(JSONObject().put("type", "secret_text").put("name", "CF_API_TOKEN").put("text", token))
        .put(JSONObject().put("type", "plain_text").put("name", "CF_ACCOUNT_ID").put("text", account))
        .put(JSONObject().put("type", "plain_text").put("name", "SCRIPT_API").put("text", apiName))
        .put(JSONObject().put("type", "plain_text").put("name", "SCRIPT_TRACK").put("text", trackName))

    fun trackBindings(): JSONArray = JSONArray()
        .put(JSONObject().put("type", "d1").put("name", "DB").put("id", dbId))

    val apiUrl get() = "https://$apiName.$subdomain.workers.dev"

    // 전체 순서 (계정·주소는 미리 정해 둬요)
    fun runAll() {
        ensureD1()
        ensureR2()
        val files = download()
        uploadStatic(files)
        uploadWorker(trackName, files.getValue("track-worker.js"), trackBindings())
        uploadWorker(apiName, files.getValue("worker.js"), apiBindings())
        schedules(apiName, listOf("*/10 * * * *", "0 23 * * *", "0 19 * * *"))
        // workers.dev 주소 켜기는 가끔 조용히 실패해요: 상태를 다시 확인해서 꺼져 있으면 한 번 더
        for (n in listOf(trackName, apiName)) runCatching {
            val st = cf("/accounts/$account/workers/scripts/$n/subdomain") as? JSONObject
            if (st?.optBoolean("enabled", true) == false) cf("/accounts/$account/workers/scripts/$n/subdomain", "POST", JSONObject().put("enabled", true).put("previews_enabled", false).toString().toByteArray())
        }
        say("다 됐어요! 서버가 켜질 때까지 잠깐 기다려요…")
    }

    companion object {
        fun randomToken(): String {
            val b = ByteArray(24); SecureRandom().nextBytes(b)
            return android.util.Base64.encodeToString(b, android.util.Base64.URL_SAFE or android.util.Base64.NO_WRAP or android.util.Base64.NO_PADDING)
        }
        fun enc(s: String): String = URLEncoder.encode(s, "UTF-8").replace("+", "%20")
        fun typeOf(n: String) = when (n.substringAfterLast('.').lowercase()) {
            "html" -> "text/html; charset=utf-8"; "js" -> "text/javascript; charset=utf-8"; "css" -> "text/css; charset=utf-8"
            "json" -> "application/json"; "webp" -> "image/webp"; "png" -> "image/png"; "svg" -> "image/svg+xml"; "jpg", "jpeg" -> "image/jpeg"
            else -> "application/octet-stream"
        }
    }
}
