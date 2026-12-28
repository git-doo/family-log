package com.familylog.app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

// 앱 안에 저장하는 값들 (서버 주소, 기기 키, 위젯 자료, 위젯 종류)
object Prefs {
    private fun sp(c: Context): SharedPreferences = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE)

    fun baseUrl(c: Context): String = sp(c).getString("base", BuildConfig.DEFAULT_URL) ?: BuildConfig.DEFAULT_URL
    fun setBaseUrl(c: Context, v: String) = sp(c).edit().putString("base", v.trim().trimEnd('/')).apply()

    // 웹앱이 알려 주는 기기 정보: { member, key, track, api, admin, name }
    fun device(c: Context): JSONObject? = sp(c).getString("device", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
    fun setDevice(c: Context, json: String) = sp(c).edit().putString("device", json).apply()

    fun widgetData(c: Context): JSONObject? = sp(c).getString("wdata", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
    fun setWidgetData(c: Context, json: String) = sp(c).edit().putString("wdata", json).apply()

    fun widgetKind(c: Context, id: Int): String = sp(c).getString("wk_$id", "cal") ?: "cal"
    fun setWidgetKind(c: Context, id: Int, k: String) = sp(c).edit().putString("wk_$id", k).apply()

    fun mapCache(c: Context): JSONObject? = sp(c).getString("wmap", null)?.let { runCatching { JSONObject(it) }.getOrNull() }
    fun setMapCache(c: Context, json: String) = sp(c).edit().putString("wmap", json).apply()

    // 글자 크기 (%) — 휴대폰 글꼴 크기와 상관없이 크롬과 같게(100) 시작해요
    fun textZoom(c: Context): Int = sp(c).getInt("zoom", 100)
    fun setTextZoom(c: Context, v: Int) = sp(c).edit().putInt("zoom", v).apply()

    var Context.volConnected: Long
        get() = sp(this).getLong("vol_conn", 0)
        set(v) { sp(this).edit().putLong("vol_conn", v).apply() }

    var Context.volLastKey: Long
        get() = sp(this).getLong("vol_key", 0)
        set(v) { sp(this).edit().putLong("vol_key", v).apply() }

    var Context.punchLast: String
        get() = sp(this).getString("punch_last", "") ?: ""
        set(v) { sp(this).edit().putString("punch_last", v).apply() }

    var Context.locationOn: Boolean
        get() = sp(this).getBoolean("loc_on", false)
        set(v) { sp(this).edit().putBoolean("loc_on", v).apply() }

    var Context.lastFix: Long
        get() = sp(this).getLong("loc_last", 0)
        set(v) { sp(this).edit().putLong("loc_last", v).apply() }

    var Context.lastSent: String
        get() = sp(this).getString("loc_sent", "") ?: ""
        set(v) { sp(this).edit().putString("loc_sent", v).apply() }
}
