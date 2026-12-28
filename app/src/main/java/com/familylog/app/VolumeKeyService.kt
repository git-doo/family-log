package com.familylog.app

import android.accessibilityservice.AccessibilityService
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import com.familylog.app.Prefs.volConnected
import com.familylog.app.Prefs.volLastKey

// 볼륨 키를 위·아래 상관없이 빠르게 두 번 누르면 → 출퇴근 '후보' 기록.
// 첫 번째 누름은 평소처럼 소리가 바뀌고, 두 번째 누름만 막아요.
// 소리 조절로 두 번 누른 것과 구분하려고, 서버는 회사 영역 입·출 시각(위치 기준) 30분 안쪽인 후보만 근무 기록에 넣어요.
class VolumeKeyService : AccessibilityService() {
    private var lastDown = 0L    // 직전에 누른 시각 (0 = 없음)
    private var swallowUp = 0    // 막은 누름의 '뗌'도 막기 (키 코드)
    private var lastFire = -COOL_MS // 연타로 여러 번 기록되지 않게

    public override fun onKeyEvent(event: KeyEvent): Boolean {
        val code = event.keyCode
        if (code != KeyEvent.KEYCODE_VOLUME_UP && code != KeyEvent.KEYCODE_VOLUME_DOWN) return false
        when (event.action) {
            KeyEvent.ACTION_DOWN -> {
                if (event.repeatCount > 0) return swallowUp == code
                applicationContext.volLastKey = System.currentTimeMillis()
                val t = event.eventTime
                val prev = lastDown
                if (prev > 0 && t - prev <= GAP_MS && t - lastFire > COOL_MS) {
                    lastDown = 0
                    lastFire = t
                    swallowUp = code
                    Punch.run(applicationContext, dbl = true)
                    return true
                }
                lastDown = t
                return false
            }
            KeyEvent.ACTION_UP -> {
                if (swallowUp == code) { swallowUp = 0; return true }
                return false
            }
        }
        return false
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        applicationContext.volConnected = System.currentTimeMillis()
        serviceInfo = serviceInfo.apply { flags = flags or android.accessibilityservice.AccessibilityServiceInfo.FLAG_REQUEST_FILTER_KEY_EVENTS }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {}
    override fun onInterrupt() {}

    companion object {
        const val GAP_MS = 600L    // 두 번 누름 간격
        const val COOL_MS = 3000L  // 기록 뒤 3초는 다시 안 함
    }
}
