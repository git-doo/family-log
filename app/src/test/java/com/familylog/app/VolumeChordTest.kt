package com.familylog.app

import android.view.KeyEvent
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class VolumeChordTest {
    private fun ev(t: Long, action: Int, code: Int) = KeyEvent(t, t, action, code, 0)
    private val UP = KeyEvent.KEYCODE_VOLUME_UP
    private val DN = KeyEvent.KEYCODE_VOLUME_DOWN

    @Test fun slowPressesPassThrough() {
        val s = Robolectric.setupService(VolumeKeyService::class.java)
        assertEquals(false, s.onKeyEvent(ev(1000, KeyEvent.ACTION_DOWN, UP)))
        assertEquals(false, s.onKeyEvent(ev(1100, KeyEvent.ACTION_UP, UP)))
        assertEquals(false, s.onKeyEvent(ev(2000, KeyEvent.ACTION_DOWN, UP)))
        assertEquals(false, s.onKeyEvent(ev(2100, KeyEvent.ACTION_UP, UP)))
    }

    @Test fun doublePressAnyKeysFiresOnce() {
        val s = Robolectric.setupService(VolumeKeyService::class.java)
        assertEquals(false, s.onKeyEvent(ev(1000, KeyEvent.ACTION_DOWN, UP)))
        assertEquals(false, s.onKeyEvent(ev(1080, KeyEvent.ACTION_UP, UP)))
        // 다른 쪽 키여도 두 번째 누름 = 기록, 그 누름과 뗌은 막아요
        assertEquals(true, s.onKeyEvent(ev(1300, KeyEvent.ACTION_DOWN, DN)))
        assertEquals(true, s.onKeyEvent(ev(1380, KeyEvent.ACTION_UP, DN)))
        // 바로 이어 누른 세 번째는 평소처럼
        assertEquals(false, s.onKeyEvent(ev(1600, KeyEvent.ACTION_DOWN, UP)))
        assertEquals(false, s.onKeyEvent(ev(1680, KeyEvent.ACTION_UP, UP)))
        // 3초 안에 또 두 번 눌러도 기록 안 함
        assertEquals(false, s.onKeyEvent(ev(1900, KeyEvent.ACTION_DOWN, UP)))
        assertEquals(false, s.onKeyEvent(ev(1950, KeyEvent.ACTION_UP, UP)))
    }

    @Test fun sameKeyTwiceFires() {
        val s = Robolectric.setupService(VolumeKeyService::class.java)
        assertEquals(false, s.onKeyEvent(ev(5000, KeyEvent.ACTION_DOWN, DN)))
        assertEquals(false, s.onKeyEvent(ev(5070, KeyEvent.ACTION_UP, DN)))
        assertEquals(true, s.onKeyEvent(ev(5300, KeyEvent.ACTION_DOWN, DN)))
        assertEquals(true, s.onKeyEvent(ev(5370, KeyEvent.ACTION_UP, DN)))
    }
}
