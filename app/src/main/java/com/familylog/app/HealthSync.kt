package com.familylog.app

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.util.concurrent.TimeUnit

// 헬스 커넥트에서 수면·걸음·심박을 읽어 우리 집 서버(track)로 보내요.
// 삼성 헬스·갤럭시 워치·핏빗·가민·샤오미 등 헬스 커넥트에 기록을 넘기는 앱이면 모두 돼요.
object HealthSync {
    val PERMS = setOf(
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
    )

    fun available(c: Context) = HealthConnectClient.getSdkStatus(c) == HealthConnectClient.SDK_AVAILABLE

    suspend fun granted(c: Context): Boolean {
        if (!available(c)) return false
        return HealthConnectClient.getOrCreate(c).permissionController.getGrantedPermissions().containsAll(PERMS)
    }

    // 우선 기기: 같은 시간대에 여러 앱이 기록하면 이 앱 것만 (비어 있으면 모두)
    private fun prefer(c: Context) = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE).getString("hc_prefer", "") ?: ""
    fun setPrefer(c: Context, pkg: String) = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE).edit().putString("hc_prefer", pkg).apply()

    // 마지막으로 보낸 때부터(처음엔 3일 전부터) 지금까지
    suspend fun syncOnce(c: Context): String {
        if (!available(c)) return "헬스 커넥트가 없어요"
        val (track, key, _) = Net.track(c) ?: return "아직 로그인 전이에요"
        val client = HealthConnectClient.getOrCreate(c)
        if (!client.permissionController.getGrantedPermissions().containsAll(PERMS)) return "헬스 커넥트 권한이 없어요"
        val sp = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE)
        val now = Instant.now()
        val from = Instant.ofEpochSecond(sp.getLong("hc_last", now.epochSecond - 3 * 86400) - 2 * 3600) // 늦게 들어온 기록을 위해 2시간 겹쳐 읽어요
        val range = TimeRangeFilter.between(from, now)
        val pref = prefer(c)
        fun ok(pkg: String) = pref.isBlank() || pkg == pref

        val sleep = JSONArray()
        for (r in client.readRecords(ReadRecordsRequest(SleepSessionRecord::class, range)).records) {
            if (!ok(r.metadata.dataOrigin.packageName)) continue
            val st = JSONArray()
            for (g in r.stages) st.put(JSONObject().put("stage", g.stage).put("start_time", g.startTime.toString()).put("end_time", g.endTime.toString()))
            sleep.put(JSONObject().put("session_start_time", r.startTime.toString()).put("session_end_time", r.endTime.toString()).put("stages", st))
        }
        val steps = JSONArray()
        for (r in client.readRecords(ReadRecordsRequest(StepsRecord::class, range)).records) {
            if (!ok(r.metadata.dataOrigin.packageName)) continue
            steps.put(JSONObject().put("start_time", r.startTime.toString()).put("end_time", r.endTime.toString()).put("count", r.count))
        }
        val hr = JSONArray()
        for (r in client.readRecords(ReadRecordsRequest(HeartRateRecord::class, range)).records) {
            if (!ok(r.metadata.dataOrigin.packageName)) continue
            for (s in r.samples.takeLast(400)) hr.put(JSONObject().put("time", s.time.toString()).put("bpm", s.beatsPerMinute))
        }
        if (sleep.length() == 0 && steps.length() == 0 && hr.length() == 0) { sp.edit().putLong("hc_last", now.epochSecond).apply(); return "새 기록 없음" }
        val body = JSONObject().put("sleep", sleep).put("steps", steps).put("heart_rate", hr).put("source", "familylog-app").toString()
        // 화면(메인) 스레드에서 인터넷을 쓰면 안드로이드가 막아요 → 꼭 IO 스레드에서
        val res = withContext(Dispatchers.IO) { Net.request("$track/health", "POST", body, Net.bearer(key)) }
        if (!res.ok) return "보내지 못했어요 (${res.code}${if (res.code < 0) " 서버에 닿지 않음: " + res.body.take(80) else ""})"
        sp.edit().putLong("hc_last", now.epochSecond).apply()
        return "보냈어요: 수면 ${sleep.length()} · 걸음 ${steps.length()} · 심박 ${hr.length()}"
    }

    // 어떤 앱들이 기록하고 있는지 (우선 기기 고르기용)
    suspend fun sources(c: Context): List<String> {
        if (!available(c)) return emptyList()
        val client = HealthConnectClient.getOrCreate(c)
        val now = Instant.now()
        val range = TimeRangeFilter.between(now.minusSeconds(7 * 86400), now)
        val s = linkedSetOf<String>()
        runCatching { client.readRecords(ReadRecordsRequest(StepsRecord::class, range)).records.forEach { s += it.metadata.dataOrigin.packageName } }
        runCatching { client.readRecords(ReadRecordsRequest(SleepSessionRecord::class, range)).records.forEach { s += it.metadata.dataOrigin.packageName } }
        return s.toList()
    }

    fun schedule(c: Context) {
        val req = PeriodicWorkRequestBuilder<HealthWorker>(1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("hc-sync", ExistingPeriodicWorkPolicy.KEEP, req)
    }
}

class HealthWorker(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result {
        runCatching { HealthSync.syncOnce(applicationContext) }
        return Result.success()
    }
}
