package com.familylog.app

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.CookieManager
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

// 앱 안에서 새 버전 받기
// - 받은 파일은 남겨 둬서, 설정 화면 갔다 와도 처음부터 다시 받지 않아요
// - '이 출처 허용'을 켜고 돌아오면 자동으로 설치를 이어가요
// - 앱이 직접 설치(PackageInstaller)해서, 한 번 이렇게 설치한 뒤로는 확인 창 없이 조용히 업데이트될 수 있어요 (안드로이드 12 이상)
object Updater {
    @Volatile private var busy = false
    @Volatile private var busySince = 0L
    @Volatile private var answered = false
    // 한 번 멈추면 계속 '받는 중'에 묶이지 않게: 2분 넘게 끝나지 않았으면 새로 시작할 수 있어요
    private fun stuck() = busy && System.currentTimeMillis() - busySince > 120_000
    private var pendingUrl: String? = null

    // 진행 상황을 웹 화면(업데이트 띠)에 알려 줘요: stage = perm/download/install/confirm/error/cancel
    var listener: ((String) -> Unit)? = null
    fun report(stage: String, pct: Int, text: String) {
        val j = org.json.JSONObject().put("stage", stage).put("pct", pct).put("text", text)
        runCatching { listener?.invoke(j.toString()) }
    }

    private fun file(c: Context) = File(File(c.cacheDir, "update").apply { mkdirs() }, "LifeLog.apk")

    private fun toast(a: Activity, s: String, long: Boolean = false) =
        a.runOnUiThread { Toast.makeText(a, s, if (long) Toast.LENGTH_LONG else Toast.LENGTH_SHORT).show() }

    // 문자판은 업데이트도 문자판으로 (기본판 파일로 바뀌어 문자 받기가 사라지지 않게)
    fun pick(url: String): String = if (!BuildConfig.HAS_SMS) url
        else if (url.contains("/api/app/apk") && !url.contains("kind=")) url + (if (url.contains('?')) "&" else "?") + "kind=sms"
        else url.replace("/FamilyLog.apk", "/FamilyLog-sms.apk")

    fun install(a: Activity, url0: String) {
        val url = pick(url0)
        if (busy && !stuck()) { report("download", 0, "이미 진행 중이에요. 잠시만 기다려 주세요"); return }
        pendingUrl = url
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) {
            toast(a, "'이 출처 허용'을 켜고 뒤로 가기를 누르면 설치가 이어져요", true)
            report("perm", 0, "'이 출처 허용'을 켜고 뒤로 가기를 눌러 주세요. 그러면 이어서 받아요")
            a.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${a.packageName}")))
            return
        }
        go(a, url)
    }

    // 설정 화면에서 돌아왔을 때 (MainActivity.onResume)
    fun resume(a: Activity) {
        val u = pendingUrl ?: return
        if (busy && !stuck()) return
        if (Build.VERSION.SDK_INT >= 26 && !a.packageManager.canRequestPackageInstalls()) return
        go(a, u)
    }

    private fun go(a: Activity, url: String) {
        busy = true
        busySince = System.currentTimeMillis()
        pendingUrl = null
        Lock.suppressUntil = System.currentTimeMillis() + 10 * 60_000L
        report("download", 0, "새 앱 파일을 받기 시작했어요")
        thread {
            try {
                val f = file(a)
                val con = URL(url).openConnection() as HttpURLConnection
                CookieManager.getInstance().getCookie(url)?.let { con.setRequestProperty("Cookie", it) }
                con.connectTimeout = 15000; con.readTimeout = 60000
                if (con.responseCode != 200) throw Exception("서버 응답 ${con.responseCode}")
                val tmp = File(f.parentFile, "dl.tmp")
                val total = con.contentLengthLong.takeIf { it > 0 } ?: 2_600_000L
                var got = 0L
                var last = -1
                con.inputStream.use { input ->
                    tmp.outputStream().use { out ->
                        val buf = ByteArray(32 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            got += n
                            val pct = (got * 100 / total).toInt().coerceAtMost(99)
                            if (pct >= last + 3) {
                                last = pct
                                report("download", pct, "새 앱 파일 받는 중 · ${"%.1f".format(got / 1048576f)} / ${"%.1f".format(total / 1048576f)}MB")
                            }
                        }
                    }
                }
                con.disconnect()
                if (tmp.length() < 100_000) throw Exception("받은 파일이 이상해요")
                tmp.renameTo(f)
                report("install", 100, "다 받았어요. 설치를 준비하는 중이에요…")
                answered = false
                lastFile = f
                triedFallback = false
                session(a, f)
                // 설치 확인 창이 15초 안에 안 뜨면, 기본 설치 화면으로 바로 열어요
                android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ if (!answered) fallback(a, f) }, 15_000)
            } catch (e: Exception) {
                toast(a, "업데이트를 받지 못했어요: ${e.message}", true)
                report("error", 0, "업데이트를 받지 못했어요: ${e.message}")
                busy = false
            }
        }
    }

    private fun session(c: Context, f: File) {
        val pi = c.packageManager.packageInstaller
        val p = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        p.setAppPackageName(c.packageName)
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val id = pi.createSession(p)
        pi.openSession(id).use { s ->
            f.inputStream().use { input -> s.openWrite("app.apk", 0, f.length()).use { out -> input.copyTo(out); s.fsync(out) } }
            val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
            val cb = PendingIntent.getBroadcast(c, 7, Intent(c, UpdateReceiver::class.java), flags)
            s.commit(cb.intentSender)
        }
    }

    fun done() { busy = false; answered = true }
    fun heard() { answered = true }

    @Volatile var lastFile: File? = null
    @Volatile var triedFallback = false

    fun fallback(a: Context, f: File) {
        runCatching {
            val uri = androidx.core.content.FileProvider.getUriForFile(a, "com.familylog.app.files", f)
            triedFallback = true
            report("confirm", 100, "설치 화면을 열었어요. '업데이트'를 눌러 주세요")
            a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        }.onFailure { report("error", 0, "설치 화면을 열지 못했어요: ${it.message}") }
        busy = false
    }

    // 설치가 끝나 앱이 새로 바뀌면: 알림을 눌러 바로 열 수 있게
    fun notifyUpdated(c: Context) {
        Notify.channels(c)
        val v = runCatching { c.packageManager.getPackageInfo(c.packageName, 0).versionName }.getOrNull() ?: ""
        val n = NotificationCompat.Builder(c, Notify.CH_PUNCH)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("우리가족 기록장 $v 업데이트 완료")
            .setContentText("눌러서 열기")
            .setAutoCancel(true)
            .setContentIntent(Notify.openApp(c))
            .build()
        runCatching { NotificationManagerCompat.from(c).notify(1002, n) }
    }
}

class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val confirm = (if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java) else i.getParcelableExtra(Intent.EXTRA_INTENT)) ?: return
                Updater.heard()
                Updater.report("confirm", 100, "설치 확인 창에서 '업데이트'를 눌러 주세요. 끝나면 앱이 새 버전으로 바뀌어요")
                c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            PackageInstaller.STATUS_SUCCESS -> { Updater.done(); Updater.report("done", 100, "설치했어요. 앱이 새 버전으로 다시 열려요") }
            else -> {
                Updater.done()
                val msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: ""
                if (i.getIntExtra(PackageInstaller.EXTRA_STATUS, 0) != PackageInstaller.STATUS_FAILURE_ABORTED) {
                    Toast.makeText(c, "설치하지 못했어요 $msg", Toast.LENGTH_LONG).show()
                    Updater.report("error", 0, "설치하지 못했어요 $msg")
                } else {
                    // 확인 창이 막히거나(자동 차단기·Play 프로텍트) 닫히면: 한 번은 기본 설치 화면으로 다시 열어 봐요
                    val f = Updater.lastFile
                    if (f != null && f.exists() && !Updater.triedFallback) Updater.fallback(c, f)
                    else Updater.report("cancel", 0, "설치가 취소됐어요. 삼성 '자동 차단기'가 켜져 있으면 끄고 다시 시도해 주세요 ${msg}".trim())
                }
            }
        }
    }
}
