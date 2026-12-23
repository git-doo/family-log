package com.familylog.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

// 사진·업데이트 파일을 올리는 동안 앱이 뒤로 가거나 화면이 꺼져도 끝까지 올리도록 붙잡아 두는 서비스.
// 알림줄에 "올리는 중… 3개 완료"를 보여 주고, 다 끝나면 스스로 꺼져요.
class BusyService : Service() {
    private var lock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = build(this, intent?.getStringExtra("text") ?: "올리는 중…", intent?.getIntExtra("done", -1) ?: -1, intent?.getIntExtra("total", 0) ?: 0)
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(ID, n)
        if (lock == null) lock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lifelog:busy").apply { acquire(30 * 60 * 1000L) }
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        runCatching { lock?.release() }
        lock = null
        super.onDestroy()
    }

    companion object {
        const val ID = 2101
        const val CH = "busy"
        @Volatile var running = false

        private fun channel(c: Context) {
            c.getSystemService(NotificationManager::class.java)
                .createNotificationChannel(NotificationChannel(CH, "올리기 진행", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        }

        fun build(c: Context, text: String, done: Int, total: Int): android.app.Notification {
            channel(c)
            val b = NotificationCompat.Builder(c, CH)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("우리가족 기록장")
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(Notify.openApp(c))
            if (total > 0 && done >= 0) b.setProgress(total, done, false) else b.setProgress(0, 0, true)
            return b.build()
        }

        fun update(c: Context, text: String, done: Int, total: Int) {
            if (!running) {
                running = true
                val i = Intent(c, BusyService::class.java).putExtra("text", text).putExtra("done", done).putExtra("total", total)
                runCatching { ContextCompat.startForegroundService(c, i) }.onFailure { running = false }
            } else runCatching { NotificationManagerCompat.from(c).notify(ID, build(c, text, done, total)) }
        }

        fun finish(c: Context, text: String?) {
            if (!running) return
            running = false
            c.stopService(Intent(c, BusyService::class.java))
            if (!text.isNullOrBlank()) {
                channel(c)
                val n = NotificationCompat.Builder(c, CH)
                    .setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("우리가족 기록장")
                    .setContentText(text)
                    .setAutoCancel(true)
                    .setTimeoutAfter(8000)
                    .setContentIntent(Notify.openApp(c))
                    .build()
                runCatching { NotificationManagerCompat.from(c).notify(ID + 1, n) }
            }
        }
    }
}
