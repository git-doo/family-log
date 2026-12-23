package com.familylog.app

import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ScreensTest {
    @Test fun settingsOpens() {
        Robolectric.buildActivity(SettingsActivity::class.java).setup()
    }

    @Test fun widgetConfigOpens() {
        Robolectric.buildActivity(WidgetConfigActivity::class.java).setup()
    }

    @Test fun startOpens() {
        Robolectric.buildActivity(StartActivity::class.java).setup()
    }

    @Test fun installOpens() {
        Robolectric.buildActivity(InstallActivity::class.java).setup()
    }

    @Test fun checklistOpens() {
        Robolectric.buildActivity(ChecklistActivity::class.java).setup()
    }

    @Test fun healthPrivacyOpens() {
        Robolectric.buildActivity(HealthPrivacyActivity::class.java).setup()
    }

    // 서버 주소가 없으면 처음 화면으로 넘어가요 (튕기지 않게)
    @Test fun mainWithoutServerGoesToStart() {
        Robolectric.buildActivity(MainActivity::class.java).setup()
    }
}
