package com.familylog.app

import android.app.Activity
import android.os.Bundle

// 홈 아이콘을 길게 눌러 '지금 출퇴근 기록'을 고르면 화면 없이 바로 기록해요
class PunchActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Punch.run(applicationContext)
        finish()
    }
}
