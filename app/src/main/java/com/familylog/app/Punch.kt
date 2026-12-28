package com.familylog.app

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.familylog.app.Prefs.punchLast
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

// 지금 시각으로 입문/출문 기록 (그날 처음이면 입문, 그 뒤로는 출문)
// 서버가 잠깐 안 되거나 인터넷이 끊겨도, 누른 시각을 폰에 저장해 뒀다가 나중에 그 시각 그대로 보내요.
object Punch {
    @Volatile private var busy = false
    private val hm = SimpleDateFormat("HH:mm", Locale.KOREA)

    private fun sp(c: Context) = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE)
    // 대기열: "시각" (버튼·위젯 기록) 또는 "시각:d" (볼륨키 두 번 = 후보)
    data class Item(val at: Long, val dbl: Boolean) { override fun toString() = if (dbl) "$at:d" else "$at" }
    private fun queue(c: Context): MutableList<Item> =
        (sp(c).getString("punch_q", "") ?: "").split(',').mapNotNull { s ->
            val p = s.split(':'); p[0].toLongOrNull()?.let { Item(it, p.getOrNull(1) == "d") }
        }.toMutableList()
    private fun setQueue(c: Context, q: List<Item>) = sp(c).edit().putString("punch_q", q.joinToString(",")).apply()

    // dbl = 볼륨키 두 번 누르기: 서버에 '후보'로만 저장 → 회사 입출 시각(위치) 30분 안쪽이면 근무 기록에 반영
    fun run(c: Context, dbl: Boolean = false) {
        if (busy) return
        val t = Net.track(c)
        if (t == null) {
            if (!dbl) toast(c, "앱을 한 번 열어서 연결해 주세요")
            save(c, "❌ 연결 정보 없음 — 앱 화면을 한 번 열어 주세요")
            return
        }
        busy = true
        if (!dbl) Notify.vibrate(c, longArrayOf(0, 40))
        val at = System.currentTimeMillis() / 1000
        val item = Item(at, dbl)
        thread {
            try {
                flush(c)
                if (queue(c).isNotEmpty()) {
                    keep(c, item)
                    return@thread
                }
                val r = send(c, item)
                handle(c, r, item, late = false)
            } finally {
                busy = false
            }
        }
    }

    private fun send(c: Context, it: Item): Net.Res {
        val t = Net.track(c) ?: return Net.Res(-1, "no device")
        val body = if (it.dbl) "{\"at\":${it.at},\"src\":\"dbl\"}" else "{\"at\":${it.at}}"
        return Net.request("${t.first}/punch", "POST", body, Net.bearer(t.second))
    }

    private fun retryable(r: Net.Res) = r.code == -1 || r.code == 429 || r.code >= 500

    // 결과 처리: 성공이면 알림, 일시적인 실패면 저장해 두고 나중에 다시
    private fun handle(c: Context, r: Net.Res, item: Item, late: Boolean): Boolean {
        val j = r.json()
        if (r.ok && j != null && j.optBoolean("ok") && j.optString("kind") == "cand") {
            // 볼륨키 두 번: 회사 근처가 아니면(소리 조절) 조용히, 근처면 짧게 알려요
            val time = j.optString("time")
            val near = if (j.isNull("near")) null else j.optBoolean("near")
            if (near == false) { save(c, "🔈 $time 볼륨키 (회사 근처 아님 — 무시)"); return true }
            if (!late) Notify.vibrate(c, longArrayOf(0, 60, 80, 60))
            Notify.punch(c, "🔊 $time 볼륨키 기록", "회사 입·출 시각(위치 기준) 30분 안쪽이면 근무 기록에 반영돼요 · 눌러서 근무 달력 보기")
            save(c, "🔊 $time 볼륨키 후보 저장${if (late) " (늦게 보냄)" else ""}")
            return true
        }
        if (r.ok && j != null && j.optBoolean("ok")) {
            val label = j.optString("label", "기록")
            val time = j.optString("time")
            val tail = if (late) " (늦게 보냄)" else ""
            if (!late) Notify.vibrate(c, if (label == "입문") longArrayOf(0, 80, 90, 80) else longArrayOf(0, 200))
            Notify.punch(c, "$label $time 기록했어요$tail", "눌러서 근무 달력 보기")
            if (!late) toast(c, "$label $time 기록")
            save(c, "✅ $label $time 기록됨$tail")
            return true
        }
        if (retryable(r) && !late) {
            keep(c, item)
            return false
        }
        if (item.dbl) { save(c, "❌ 볼륨키 후보 저장 실패 (${r.code})"); return true }
        if (late && retryable(r)) return false
        Notify.vibrate(c, longArrayOf(0, 300, 100, 300))
        val msg = j?.optString("error")?.takeIf { it.isNotBlank() } ?: "알 수 없는 오류 (${r.code})"
        Notify.punch(c, "출퇴근 기록을 못 했어요", msg)
        toast(c, "❌ 출퇴근 기록 실패: $msg")
        save(c, "❌ 실패 (${r.code}): $msg")
        return true // 다시 보내도 안 될 오류라 대기열에서 빼요
    }

    private fun keep(c: Context, item: Item) {
        val q = queue(c)
        if (q.none { it.at == item.at }) q.add(item)
        setQueue(c, q)
        val time = hm.format(java.util.Date(item.at * 1000))
        if (item.dbl) { save(c, "⏳ $time 볼륨키 저장됨 (연결되면 자동 전송)"); schedule(c); return }
        Notify.vibrate(c, longArrayOf(0, 60, 60, 60, 60, 60))
        Notify.punch(c, "$time 저장해 뒀어요", "지금은 서버에 못 보내서, 연결되면 이 시각 그대로 자동으로 보내요")
        toast(c, "⏳ $time 저장 · 나중에 자동으로 보내요")
        save(c, "⏳ $time 저장됨 (서버 연결되면 자동 전송, 대기 ${q.size}건)")
        schedule(c)
    }

    // 저장해 둔 기록을 순서대로 보내요. 다 보냈으면 true
    fun flush(c: Context): Boolean {
        val q = queue(c)
        while (q.isNotEmpty()) {
            val it0 = q.first()
            if (!handle(c, send(c, it0), it0, late = true)) {
                setQueue(c, q); return false
            }
            q.removeAt(0)
            setQueue(c, q)
        }
        return true
    }

    fun retryIfPending(c: Context) { if (queue(c).isNotEmpty()) schedule(c) }

    fun schedule(c: Context) {
        val req = OneTimeWorkRequestBuilder<PunchRetry>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setInitialDelay(5, TimeUnit.MINUTES)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 10, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(c).enqueueUniqueWork("punch-retry", ExistingWorkPolicy.KEEP, req)
    }

    private fun save(c: Context, s: String) {
        c.punchLast = SimpleDateFormat("M/d HH:mm:ss", Locale.KOREA).format(java.util.Date()) + " · " + s
        // 출퇴근 버튼·오늘 요약 위젯에 바로 반영
        Handler(Looper.getMainLooper()).post { runCatching { LifeWidget.updateAll(c) } }
    }

    private fun toast(c: Context, s: String) = Handler(Looper.getMainLooper()).post { Toast.makeText(c, s, Toast.LENGTH_LONG).show() }
}

class PunchRetry(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result = if (Punch.flush(applicationContext)) Result.success() else Result.retry()
}
