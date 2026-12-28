package com.familylog.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONArray
import kotlin.concurrent.thread

// 문자를 받으면: ⚙ 카드·은행 문자에서 고른 카드사·은행 문자만 서버로 보내요.
// 인증번호·광고·대화 같은 다른 문자는 휴대폰 밖으로 나가지 않아요.
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        val parts = runCatching { Telephony.Sms.Intents.getMessagesFromIntent(i) }.getOrNull() ?: return
        val text = parts.joinToString("") { it.messageBody ?: "" }
        if (!SmsFilter.wanted(c, text)) return
        val pending = goAsync()
        thread {
            try {
                if (!SmsFilter.send(c, text)) { SmsFilter.queue(c, text); SmsRetry.schedule(c) }
            } finally { pending.finish() }
        }
    }
}

object SmsFilter {
    private fun sp(c: Context) = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE)

    // 웹앱이 알려 준 형식들의 match 글자 (정규식)
    fun setFormats(c: Context, json: String) {
        val arr = runCatching { JSONArray(json) }.getOrNull() ?: JSONArray()
        val list = JSONArray()
        for (k in 0 until arr.length()) arr.optJSONObject(k)?.optString("match")?.takeIf { it.isNotBlank() }?.let { list.put(it) }
        sp(c).edit().putString("sms_match", list.toString()).apply()
    }

    fun patterns(c: Context): List<Regex> {
        val arr = runCatching { JSONArray(sp(c).getString("sms_match", "[]")) }.getOrNull() ?: JSONArray()
        return (0 until arr.length()).mapNotNull { runCatching { Regex(arr.getString(it)) }.getOrNull() }
    }

    fun wanted(c: Context, text: String): Boolean {
        if (text.isBlank()) return false
        val ps = patterns(c)
        if (ps.isEmpty()) return false
        // 돈 문자처럼 보이는 것만 (숫자,숫자 원 / 승인·출금·입금)
        if (!Regex("\\d[\\d,]*\\s*원|승인|출금|입금|취소").containsMatchIn(text)) return false
        val flat = text.replace(Regex("\\s+"), " ")
        return ps.any { it.containsMatchIn(flat) || it.containsMatchIn(text) }
    }

    fun send(c: Context, text: String): Boolean {
        val (track, key, _) = Net.track(c) ?: return false
        val r = Net.request("$track/sms", "POST", text, Net.bearer(key), "text/plain; charset=utf-8")
        return r.ok || r.code == 400 // 400 = 서버가 못 읽는 모양: 다시 보내도 같아요
    }

    fun queue(c: Context, text: String) {
        val arr = runCatching { JSONArray(sp(c).getString("sms_queue", "[]")) }.getOrNull() ?: JSONArray()
        if (arr.length() < 200) arr.put(text)
        sp(c).edit().putString("sms_queue", arr.toString()).apply()
    }

    fun flush(c: Context): Boolean {
        val arr = runCatching { JSONArray(sp(c).getString("sms_queue", "[]")) }.getOrNull() ?: return true
        val left = JSONArray()
        for (k in 0 until arr.length()) { val t = arr.getString(k); if (!send(c, t)) left.put(t) }
        sp(c).edit().putString("sms_queue", left.toString()).apply()
        return left.length() == 0
    }
}

class SmsRetry(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result = if (SmsFilter.flush(applicationContext)) Result.success() else Result.retry()

    companion object {
        fun schedule(c: Context) {
            val req = OneTimeWorkRequestBuilder<SmsRetry>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(c).enqueueUniqueWork("sms-retry", ExistingWorkPolicy.KEEP, req)
        }
    }
}
