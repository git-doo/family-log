package com.familylog.app

import android.content.Context
import java.security.MessageDigest
import java.security.SecureRandom

// 앱 잠금 설정: 없음 / 숫자 4자리 / 패턴 / 지문(생체 + 숫자 4자리 예비)
object Lock {
    const val NONE = "none"; const val PIN = "pin"; const val PATTERN = "pattern"; const val BIO = "bio"
    private fun sp(c: Context) = c.getSharedPreferences("lifelog_lock", Context.MODE_PRIVATE)

    @Volatile var unlockedAt = 0L        // 마지막으로 잠금을 푼 시각
    @Volatile var backgroundAt = 0L      // 앱이 화면에서 사라진 시각 (0 = 지금 보이는 중)
    @Volatile var suppressUntil = 0L     // 사진 고르기·설치 화면처럼 잠깐 나갔다 오는 동안은 잠그지 않아요
    @Volatile var showing = false

    fun mode(c: Context): String = sp(c).getString("mode", NONE) ?: NONE
    fun delayMs(c: Context): Long = sp(c).getLong("delay", 60_000L)
    fun setDelay(c: Context, ms: Long) = sp(c).edit().putLong("delay", ms).apply()
    fun hasPin(c: Context) = !sp(c).getString("pin", null).isNullOrBlank()
    fun hasPattern(c: Context) = !sp(c).getString("pattern", null).isNullOrBlank()

    private fun salt(c: Context): String {
        var s = sp(c).getString("salt", null)
        if (s == null) {
            val b = ByteArray(16); SecureRandom().nextBytes(b)
            s = b.joinToString("") { "%02x".format(it) }
            sp(c).edit().putString("salt", s).apply()
        }
        return s
    }

    private fun hash(c: Context, v: String): String =
        MessageDigest.getInstance("SHA-256").digest((salt(c) + ":" + v).toByteArray()).joinToString("") { "%02x".format(it) }

    fun setPin(c: Context, pin: String) = sp(c).edit().putString("pin", hash(c, "pin:$pin")).apply()
    fun setPattern(c: Context, pat: String) = sp(c).edit().putString("pattern", hash(c, "pat:$pat")).apply()
    fun checkPin(c: Context, pin: String) = hasPin(c) && sp(c).getString("pin", "") == hash(c, "pin:$pin")
    fun checkPattern(c: Context, pat: String) = hasPattern(c) && sp(c).getString("pattern", "") == hash(c, "pat:$pat")

    fun setMode(c: Context, m: String) {
        val e = sp(c).edit().putString("mode", m)
        if (m == NONE) e.remove("pin").remove("pattern")
        if (m == PIN || m == BIO) e.remove("pattern")
        if (m == PATTERN) e.remove("pin")
        e.apply()
        unlockedAt = System.currentTimeMillis()
    }

    // 지금 잠금 화면을 띄워야 하나?
    fun needed(c: Context): Boolean {
        if (mode(c) == NONE || showing) return false
        val now = System.currentTimeMillis()
        if (now < suppressUntil) return false
        if (unlockedAt == 0L) return true                 // 앱을 새로 켰을 때
        val away = if (backgroundAt > 0) now - backgroundAt else 0L
        return backgroundAt > 0 && away >= delayMs(c)
    }

    fun label(c: Context) = when (mode(c)) { PIN -> "숫자 4자리"; PATTERN -> "패턴"; BIO -> "지문(생체) + 숫자 4자리"; else -> "없음" }
}
