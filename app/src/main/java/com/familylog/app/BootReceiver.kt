package com.familylog.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.familylog.app.Prefs.locationOn

// 폰을 다시 켜거나 앱이 업데이트되면 위치 기록과 위젯 새로 고침을 다시 시작해요
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (c.locationOn) LocationService.start(c)
        WidgetWork.schedule(c)
        if (i.action == Intent.ACTION_MY_PACKAGE_REPLACED) Updater.notifyUpdated(c)
    }
}
