package com.familylog.app

import android.appwidget.AppWidgetManager
import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

// 지도 위젯: 15분마다(안드로이드가 허락하는 가장 짧은 간격) 오늘 동선을 받아 새로 그려요.
// 이 앱이 위치를 기록 중이면, 새 위치가 생길 때마다 바로 다시 그려요 (LocationService)
class WidgetWork(c: Context, p: WorkerParameters) : Worker(c, p) {
    override fun doWork(): Result {
        val c = applicationContext
        val m = AppWidgetManager.getInstance(c)
        val mapIds = LifeWidget.ids(c).filter { LifeWidget.kindOf(c, it) == "map" }
        if (mapIds.isEmpty()) return Result.success()
        val data = WidgetRender.fetchTrack(c) ?: return Result.retry()
        for (id in mapIds) {
            val (w, h) = LifeWidget.sizePx(c, m, id)
            val bmp = WidgetRender.map(c, data, w, h)
            LifeWidget.render(c, m, id, bmp)
        }
        return Result.success()
    }

    companion object {
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(c: Context) {
            val req = PeriodicWorkRequestBuilder<WidgetWork>(15, TimeUnit.MINUTES).setConstraints(net).build()
            WorkManager.getInstance(c).enqueueUniquePeriodicWork("widget-map15", ExistingPeriodicWorkPolicy.KEEP, req)
            WorkManager.getInstance(c).cancelUniqueWork("widget-map")
        }

        // 이 폰에서 방금 받은 위치를 지도 위젯에 바로 더해서 그려요 (1분에 한 번까지)
        @Volatile private var lastLocal = 0L
        fun addLocal(c: Context, tst: Long, lat: Double, lng: Double) {
            val ids = LifeWidget.ids(c).filter { LifeWidget.kindOf(c, it) == "map" }
            if (ids.isEmpty()) return
            val day = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("Asia/Seoul") }.format(java.util.Date(tst * 1000))
            val j = Prefs.mapCache(c)?.takeIf { it.optString("day") == day } ?: org.json.JSONObject().put("day", day).put("pts", org.json.JSONArray())
            j.getJSONArray("pts").put(org.json.JSONArray().put(tst).put(lat).put(lng))
            Prefs.setMapCache(c, j.toString())
            if (System.currentTimeMillis() - lastLocal < 60_000) return
            lastLocal = System.currentTimeMillis()
            kotlin.concurrent.thread {
                val m = AppWidgetManager.getInstance(c)
                for (id in ids) {
                    val (w, h) = LifeWidget.sizePx(c, m, id)
                    LifeWidget.render(c, m, id, WidgetRender.map(c, j, w, h))
                }
            }
        }

        fun now(c: Context) {
            val req = OneTimeWorkRequestBuilder<WidgetWork>().setConstraints(net).build()
            WorkManager.getInstance(c).enqueueUniqueWork("widget-map-now", ExistingWorkPolicy.REPLACE, req)
        }
    }
}
