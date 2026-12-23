package com.familylog.app

import android.content.Context
import android.util.Base64
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// 위치 서버(life-log-track)와 주고받기. 웹 로그인(Cloudflare Access) 없이 기기 키로 들어가요
object Net {
    data class Res(val code: Int, val body: String) {
        val ok get() = code in 200..299
        fun json(): JSONObject? = runCatching { JSONObject(body) }.getOrNull()
    }

    fun request(url: String, method: String = "GET", body: String? = null, auth: String? = null, type: String = "application/json"): Res {
        val con = (URL(url).openConnection() as HttpURLConnection)
        try {
            con.requestMethod = method
            con.connectTimeout = 15000
            con.readTimeout = 20000
            con.setRequestProperty("User-Agent", "LifeLogApp/${BuildConfig.VERSION_NAME}")
            if (auth != null) con.setRequestProperty("Authorization", auth)
            if (body != null) {
                con.doOutput = true
                con.setRequestProperty("Content-Type", type)
                con.outputStream.use { it.write(body.toByteArray()) }
            }
            val code = con.responseCode
            val text = (if (code >= 400) con.errorStream else con.inputStream)?.bufferedReader()?.use { it.readText() } ?: ""
            return Res(code, text)
        } catch (e: Exception) {
            return Res(-1, e.message ?: "network error")
        } finally {
            con.disconnect()
        }
    }

    fun track(c: Context): Triple<String, String, String>? {
        val d = Prefs.device(c) ?: return null
        val t = d.optString("track"); val k = d.optString("key"); val m = d.optString("member")
        return if (t.isBlank() || k.isBlank()) null else Triple(t.trimEnd('/'), k, m)
    }

    fun bearer(key: String) = "Bearer $key"
    fun basic(user: String, pass: String) = "Basic " + Base64.encodeToString("$user:$pass".toByteArray(), Base64.NO_WRAP)
}
