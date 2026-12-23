package com.familylog.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import java.io.File
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import com.familylog.app.Prefs.locationOn
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

// 앱 화면: 우리가족 기록장 웹앱을 그대로 열어요. 웹앱과는 window.LifeLogApp 으로 이야기해요
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private var fileCb: ValueCallback<Array<Uri>>? = null
    private var pendingPerm: PermissionRequest? = null
    private var geoCb: Pair<String, GeolocationPermissions.Callback>? = null

    private val pickFiles = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        Lock.suppressUntil = System.currentTimeMillis() + 3000
        val cb = fileCb; fileCb = null
        // 여러 장 고르면 사진이 data가 아니라 clipData에 들어와요 (기본 parseResult는 이걸 못 읽어서 여러 장 올리기가 안 됐어요)
        val d = r.data
        val clip = d?.clipData
        val uris: Array<Uri>? = when {
            r.resultCode != RESULT_OK -> null
            clip != null && clip.itemCount > 0 -> Array(clip.itemCount) { clip.getItemAt(it).uri }
            d?.data != null -> arrayOf(d.data!!)
            else -> WebChromeClient.FileChooserParams.parseResult(r.resultCode, d)
        }
        cb?.onReceiveValue(uris)
    }

    private val askPerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        pendingPerm?.let { req ->
            val ok = mutableListOf<String>()
            if (res[Manifest.permission.CAMERA] == true || has(Manifest.permission.CAMERA)) ok += req.resources.filter { it == PermissionRequest.RESOURCE_VIDEO_CAPTURE }
            if (res[Manifest.permission.RECORD_AUDIO] == true || has(Manifest.permission.RECORD_AUDIO)) ok += req.resources.filter { it == PermissionRequest.RESOURCE_AUDIO_CAPTURE }
            if (ok.isEmpty()) req.deny() else req.grant(ok.toTypedArray())
            pendingPerm = null
        }
        geoCb?.let { (origin, cb) ->
            cb.invoke(origin, has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION), false)
            geoCb = null
        }
    }

    private fun has(p: String) = ContextCompat.checkSelfPermission(this, p) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 서버 주소가 아직 없으면 처음 화면(초대 QR · 서버 만들기 · 관리자 복구)으로
        if (Prefs.baseUrl(this).isBlank()) {
            startActivity(Intent(this, StartActivity::class.java))
            finish()
            return
        }
        Notify.channels(this)
        web = WebView(this)
        // 앱이 뒤로 가도 웹 화면(올리기 작업)이 느려지거나 멈추지 않게 중요도를 유지해요
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
        setContentView(Bars.wrap(this, web))
        Updater.listener = { j -> runOnUiThread { if (::web.isInitialized) web.evaluateJavascript("window.__apkProgress&&window.__apkProgress($j)", null) } }
        App.takeCrash(this)?.let { msg ->
            android.app.AlertDialog.Builder(this)
                .setTitle("지난번에 앱이 튕겼어요")
                .setMessage("이 화면을 캡처해서 보내 주시면 고칠게요.\n\n$msg")
                .setPositiveButton("닫기", null)
                .setNeutralButton("복사") { _, _ ->
                    (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager)
                        .setPrimaryClip(android.content.ClipData.newPlainText("crash", msg))
                }
                .show()
        }
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setGeolocationEnabled(true)
            textZoom = Prefs.textZoom(this@MainActivity)
            allowFileAccess = false
            // 구글 로그인 등이 막히지 않게 일반 크롬처럼 보이게 해요
            userAgentString = userAgentString.replace("; wv", "").replace(Regex(" Version/\\d+(\\.\\d+)*"), "") + " LifeLogApp/${BuildConfig.VERSION_NAME}"
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true)
        web.addJavascriptInterface(Bridge(), "LifeLogApp")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                val u = req.url
                val host = u.host ?: ""
                // 우리 앱·로그인 화면은 안에서, 그 밖(지도 앱, 카카오, 유튜브 등)은 밖에서 열어요
                if (u.scheme == "https" && (host.endsWith("workers.dev") || host.endsWith("cloudflareaccess.com") || host.contains("accounts.google") || host.endsWith(Uri.parse(Prefs.baseUrl(this@MainActivity)).host ?: "-"))) return false
                return openOutside(u)
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                val i = p.createIntent().apply {
                    if (p.mode == FileChooserParams.MODE_OPEN_MULTIPLE) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                return try { Lock.suppressUntil = System.currentTimeMillis() + 10 * 60_000L; pickFiles.launch(Intent.createChooser(i, "파일 고르기")); true } catch (e: Exception) { fileCb = null; false }
            }

            override fun onPermissionRequest(req: PermissionRequest) {
                runOnUiThread {
                    pendingPerm = req
                    val need = mutableListOf<String>()
                    if (req.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) need += Manifest.permission.CAMERA
                    if (req.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) need += Manifest.permission.RECORD_AUDIO
                    askPerms.launch(need.toTypedArray())
                }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String, cb: GeolocationPermissions.Callback) {
                if (has(Manifest.permission.ACCESS_FINE_LOCATION)) cb.invoke(origin, true, false)
                else { geoCb = origin to cb; askPerms.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) }
            }
        }
        web.setDownloadListener { url, _, disposition, mime, _ ->
            if (url.startsWith("blob:")) {
                val name = URLUtil.guessFileName(url, disposition, mime)
                web.evaluateJavascript(
                    "(async()=>{const b=await (await fetch('$url')).blob();const r=new FileReader();r.onload=()=>LifeLogApp.saveBase64(window.__dlName||'$name',b.type||'$mime',String(r.result).split(',')[1]);r.readAsDataURL(b)})()", null
                )
            } else openOutside(Uri.parse(url))
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (web.canGoBack()) web.goBack() else finish()
            }
        })
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl(startUrl(intent))
        if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS)) askPerms.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
        if (locationOn) LocationService.start(this)
        WidgetWork.schedule(this)
        HealthSync.schedule(this)
    }

    // 카톡 '앱에서 보기' 등에서 lifelog://open?to=/?tab=med 로 열렸을 때 갈 주소
    private fun linkPath(i: Intent?): String? {
        val d = i?.data ?: return null
        if (d.scheme != "familylog") return null
        val to = d.getQueryParameter("to") ?: "/"
        return if (to.startsWith("/") && !to.startsWith("//")) to else "/"
    }

    private fun startUrl(i: Intent?): String {
        linkPath(i)?.let { return Prefs.baseUrl(this) + it }
        i?.getStringExtra("path")?.takeIf { it.startsWith("/") && !it.startsWith("//") }?.let { return Prefs.baseUrl(this) + it }
        val tab = i?.getStringExtra("tab")
        return Prefs.baseUrl(this) + (if (tab != null) "/?tab=$tab" else "/")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("path")?.takeIf { it.startsWith("/") && !it.startsWith("//") }?.let { web.loadUrl(Prefs.baseUrl(this) + it); return }
        linkPath(intent)?.let { web.loadUrl(Prefs.baseUrl(this) + it); return }
        val tab = intent.getStringExtra("tab") ?: return
        web.evaluateJavascript("(function(){var b=document.querySelector('.tabbar [data-tab=\"$tab\"]');if(b)b.click();else location.href='${startUrl(intent)}'})()", null)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) { web.settings.textZoom = Prefs.textZoom(this); web.onResume() }
        Updater.listener = { j -> runOnUiThread { if (::web.isInitialized) web.evaluateJavascript("window.__apkProgress&&window.__apkProgress($j)", null) } }
        Updater.resume(this)
        Punch.retryIfPending(this)
        // 헬스 커넥트는 앱이 열려 있을 때 읽는 게 가장 확실해요 (30분에 한 번)
        val sp = getSharedPreferences("lifelog", MODE_PRIVATE)
        if (System.currentTimeMillis() - sp.getLong("hc_try", 0) > 30 * 60_000L) {
            sp.edit().putLong("hc_try", System.currentTimeMillis()).apply()
            lifecycleScope.launch { runCatching { HealthSync.syncOnce(this@MainActivity) } }
        }
        if (getSharedPreferences("lifelog", MODE_PRIVATE).getString("sms_queue", "[]") != "[]") Thread { SmsFilter.flush(this) }.start()
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
        // 뒤로 가면 웹 화면을 쉬게 해서 서버를 쓸데없이 부르지 않게 해요 (올리는 중일 때만 예외)
        if (::web.isInitialized && !BusyService.running) web.onPause()
    }

    private fun openOutside(u: Uri): Boolean {
        return try {
            val i = if (u.scheme == "intent") Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME) else Intent(Intent.ACTION_VIEW, u)
            startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); true
        } catch (e: Exception) {
            if (u.scheme == "intent") {
                val fb = runCatching { Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url") }.getOrNull()
                if (fb != null) { web.loadUrl(fb); return true }
            }
            false
        }
    }

    // 웹앱에서 부르는 기능들
    inner class Bridge {
        @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME

        // 웹 화면이 올리기를 시작·진행·끝낼 때 알려 줘요: {"on":true,"text":"…","done":3,"total":10} / {"on":false,"text":"다 올렸어요"}
        @JavascriptInterface fun busy(json: String) {
            val j = runCatching { org.json.JSONObject(json) }.getOrNull() ?: return
            if (j.optBoolean("on")) BusyService.update(this@MainActivity, j.optString("text", "올리는 중…"), j.optInt("done", -1), j.optInt("total", 0))
            else if (!ZipUpdate.running) BusyService.finish(this@MainActivity, j.optString("text").takeIf { it.isNotBlank() })
        }

        @JavascriptInterface fun setWidgetData(json: String) {
            Prefs.setWidgetData(this@MainActivity, json)
            LifeWidget.updateAll(this@MainActivity)
        }

        @JavascriptInterface fun setDevice(json: String) {
            val before = Net.track(this@MainActivity)
            Prefs.setDevice(this@MainActivity, json)
            if (before == null) {
                LifeWidget.updateAll(this@MainActivity)
                if (locationOn) LocationService.start(this@MainActivity)
            }
        }

        @JavascriptInterface fun openSettings() {
            startActivity(Intent(this@MainActivity, SettingsActivity::class.java))
        }

        @JavascriptInterface fun punch() = Punch.run(this@MainActivity)

        // ⚙ 카드·은행 문자에서 고른 형식 → 이 휴대폰이 받을 문자 고르기에 써요
        @JavascriptInterface fun setSmsFormats(json: String) = SmsFilter.setFormats(this@MainActivity, json)

        @JavascriptInterface fun openChecklist() { startActivity(Intent(this@MainActivity, ChecklistActivity::class.java)) }

        // 헬스 커넥트를 지금 한 번 읽어 보내요 (결과는 window.__hcResult로)
        @JavascriptInterface fun healthSync() {
            lifecycleScope.launch {
                val r = runCatching { HealthSync.syncOnce(this@MainActivity) }.getOrElse { it.message ?: "실패" }
                web.evaluateJavascript("window.__hcResult&&window.__hcResult(${org.json.JSONObject.quote(r)})", null)
            }
        }

        // 서버를 다른 곳으로 바꿀 때 (처음 화면으로)
        @JavascriptInterface fun resetServer() {
            runOnUiThread {
                Prefs.setBaseUrl(this@MainActivity, "")
                CookieManager.getInstance().removeAllCookies(null)
                startActivity(Intent(this@MainActivity, StartActivity::class.java))
                finish()
            }
        }

        @JavascriptInterface fun installUpdate(url: String) = Updater.install(this@MainActivity, url)

        // 서버 업데이트 zip을 받아서 뒤에서 처리 (창을 닫아도 계속) — 이미 하는 중이면 false
        @JavascriptInterface fun zipUpdate(b64: String, origin: String): Boolean {
            if (ZipUpdate.running) return false
            val f = File(cacheDir, "server-update.zip")
            f.writeBytes(android.util.Base64.decode(b64, android.util.Base64.DEFAULT))
            return ZipUpdate.start(this@MainActivity, f, origin)
        }

        @JavascriptInterface fun saveBase64(name: String, mime: String, b64: String) {
            try {
                val bytes = Base64.decode(b64, Base64.DEFAULT)
                if (Build.VERSION.SDK_INT < 29) {
                    val dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS) ?: filesDir
                    java.io.File(dir, name).writeBytes(bytes)
                    runOnUiThread { Toast.makeText(this@MainActivity, "저장했어요: ${dir.absolutePath}/$name", Toast.LENGTH_LONG).show() }
                    return
                }
                val cv = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv) ?: throw Exception("저장 실패")
                contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                runOnUiThread { Toast.makeText(this@MainActivity, "다운로드 폴더에 저장했어요: $name", Toast.LENGTH_LONG).show() }
            } catch (e: Exception) {
                runOnUiThread { Toast.makeText(this@MainActivity, "저장하지 못했어요: ${e.message}", Toast.LENGTH_LONG).show() }
            }
        }
    }

    @Suppress("unused") private fun hideSystem(v: View) {}
}
