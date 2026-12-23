package com.familylog.app

import android.app.Application
import android.content.Context

// 앱이 튕기면 그 이유를 저장해 뒀다가, 다음에 앱을 열 때 화면에 보여 줘요 (캡처해서 보내 주시면 바로 고칠 수 있어요)
class App : Application() {
    override fun onCreate() {
        super.onCreate()
        // 앱 잠금: 앱이 화면에서 사라졌다가 돌아오면(설정한 시간 이상) 잠금 화면을 먼저 띄워요
        registerActivityLifecycleCallbacks(object : ActivityLifecycleCallbacks {
            var started = 0
            fun counts(a: android.app.Activity) = a !is PunchActivity
            override fun onActivityStarted(a: android.app.Activity) {
                if (!counts(a)) return
                started++
                if (started == 1 && a !is LockActivity && Lock.needed(a)) {
                    Lock.showing = true
                    a.startActivity(android.content.Intent(a, LockActivity::class.java).putExtra("mode", "unlock"))
                }
                if (started == 1 && !Lock.showing) Lock.backgroundAt = 0L
            }
            override fun onActivityStopped(a: android.app.Activity) {
                if (!counts(a)) return
                started = maxOf(0, started - 1)
                if (started == 0) Lock.backgroundAt = System.currentTimeMillis()
            }
            override fun onActivityCreated(a: android.app.Activity, b: android.os.Bundle?) {}
            override fun onActivityResumed(a: android.app.Activity) {}
            override fun onActivityPaused(a: android.app.Activity) {}
            override fun onActivitySaveInstanceState(a: android.app.Activity, b: android.os.Bundle) {}
            override fun onActivityDestroyed(a: android.app.Activity) {}
        })
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { t, e ->
            runCatching {
                val trace = android.util.Log.getStackTraceString(e).lines().take(25).joinToString("\n")
                getSharedPreferences("lifelog", Context.MODE_PRIVATE).edit()
                    .putString("last_crash", "앱 ${BuildConfig.VERSION_NAME} · ${java.util.Date()}\n$trace").commit()
            }
            prev?.uncaughtException(t, e)
        }
    }

    companion object {
        fun takeCrash(c: Context): String? {
            val sp = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE)
            val s = sp.getString("last_crash", null) ?: return null
            sp.edit().remove("last_crash").apply()
            return s
        }
    }
}
