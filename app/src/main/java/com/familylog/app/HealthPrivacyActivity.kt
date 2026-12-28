package com.familylog.app

import android.os.Bundle

// 헬스 커넥트 권한 화면에서 여는 안내: 무엇을 읽고, 어디로 보내는지
class HealthPrivacyActivity : FormActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        title("건강 기록 사용 안내")
        p("이 앱은 헬스 커넥트에서 수면·걸음·심박 기록만 읽어요.")
        p("읽은 기록은 우리 집 서버(내 Cloudflare 계정)로만 보내고, 가족 화면에서는 본인만 볼 수 있어요. 광고·다른 회사로 보내지 않아요.")
        p("언제든 휴대폰 설정 → 헬스 커넥트 → 앱 권한에서 끌 수 있어요. 끄면 그때부터 읽지 않아요.")
        b("닫기", primary = true) { finish() }
    }
}
