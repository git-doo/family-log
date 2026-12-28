package com.familylog.app

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class LockTest {
    @Test fun pinAndPatternCheck() {
        val c = RuntimeEnvironment.getApplication()
        Lock.setPin(c, "1234"); Lock.setMode(c, Lock.PIN)
        assertTrue(Lock.checkPin(c, "1234")); assertFalse(Lock.checkPin(c, "0000"))
        Lock.setPattern(c, "0-1-2-5"); Lock.setMode(c, Lock.PATTERN)
        assertTrue(Lock.checkPattern(c, "0-1-2-5")); assertFalse(Lock.checkPin(c, "1234"))
        Lock.setMode(c, Lock.NONE)
        assertEquals("없음", Lock.label(c)); assertFalse(Lock.needed(c))
    }

    @Test fun neededAfterAway() {
        val c = RuntimeEnvironment.getApplication()
        Lock.setPin(c, "1234"); Lock.setMode(c, Lock.PIN); Lock.setDelay(c, 60_000)
        Lock.showing = false; Lock.suppressUntil = 0
        Lock.backgroundAt = System.currentTimeMillis() - 10_000
        assertFalse(Lock.needed(c))
        Lock.backgroundAt = System.currentTimeMillis() - 120_000
        assertTrue(Lock.needed(c))
        Lock.setMode(c, Lock.NONE)
    }

    @Test fun lockScreensOpen() {
        val c = RuntimeEnvironment.getApplication()
        for (m in listOf("setpin", "setpattern", "verify", "unlock"))
            Robolectric.buildActivity(LockActivity::class.java, Intent(c, LockActivity::class.java).putExtra("mode", m)).setup()
        Lock.setPin(c, "1234"); Lock.setMode(c, Lock.BIO)
        Robolectric.buildActivity(LockActivity::class.java, Intent(c, LockActivity::class.java).putExtra("mode", "unlock")).setup()
        Lock.setMode(c, Lock.NONE)
    }
}
