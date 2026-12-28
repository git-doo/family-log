package com.familylog.app

import androidx.test.core.app.ApplicationProvider
import android.content.Context
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class SmsFilterTest {
    private val c: Context = ApplicationProvider.getApplicationContext()

    @Test fun onlyChosenCardsPass() {
        SmsFilter.setFormats(c, """[{"id":"shinhancard","name":"신한카드","kind":"card","match":"신한카드"},{"id":"kbbank","name":"KB국민은행","kind":"bank","match":"\\[KB\\]|KB국민은행|국민은행"}]""")
        assertTrue(SmsFilter.wanted(c, "[Web발신]\n신한카드(1234)승인 홍*동 12,500원(일시불)12/23 14:05 스타벅스"))
        assertTrue(SmsFilter.wanted(c, "[KB]12/23 14:05\n123456**789\n스타벅스\n출금\n12,500"))
        assertFalse(SmsFilter.wanted(c, "[Web발신]\n현대카드 M 승인 12,500원 12/23 14:05 스타벅스"))
        assertFalse(SmsFilter.wanted(c, "[신한카드] 인증번호 [123456]을 입력해 주세요"))
        assertFalse(SmsFilter.wanted(c, "엄마 오늘 늦어?"))
    }

    @Test fun nothingChosenNothingPasses() {
        SmsFilter.setFormats(c, "[]")
        assertFalse(SmsFilter.wanted(c, "신한카드(1234)승인 12,500원"))
    }
}
