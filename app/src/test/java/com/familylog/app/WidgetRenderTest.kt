package com.familylog.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class WidgetRenderTest {
    @Test fun todayDrawsWithAndWithoutData() {
        val c = RuntimeEnvironment.getApplication()
        val d = JSONObject("""{"today":"2026-12-08","work":{"now":{"in":"08:52","out":""},"days":{"2026-12-08":{"t":"3:40","off":""}}},
            "health":{"days":{"2026-12-08":{"s":6240,"z":410}}},"cal":{"days":{"2026-12-08":{"ev":["학원 상담","장보기"]}}}}""")
        val b = WidgetRender.today(c, d, 300, 300)
        assertEquals(300, b.width)
        WidgetRender.today(c, null, 200, 200)
    }
}
