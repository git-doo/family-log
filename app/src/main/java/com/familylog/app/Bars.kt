package com.familylog.app

import android.app.Activity
import android.content.res.Configuration
import android.graphics.Color
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

// 안드로이드 15부터 앱 화면이 상태바(시간·배터리) 밑까지 그려져서 아이콘이 배경에 묻혔어요.
// 화면을 상태바·내비게이션바·키보드만큼 띄우고, 그 자리를 앱 배경색으로 칠한 뒤 아이콘 색을 배경에 맞춰요.
object Bars {
    fun isDark(a: Activity) = (a.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    fun wrap(a: Activity, content: View): View {
        val dark = isDark(a)
        val bg = if (dark) Color.parseColor("#11141B") else Color.parseColor("#F5F6F2")
        val root = FrameLayout(a).apply { setBackgroundColor(bg) }
        (content.parent as? ViewGroup)?.removeView(content)
        root.addView(content, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }
        // 화면 틀(decorView)을 먼저 만들어 둬야 해요. 안 그러면 설정 화면이 열리자마자 튕겼어요
        val decor = a.window.decorView
        WindowCompat.getInsetsController(a.window, decor).apply {
            isAppearanceLightStatusBars = !dark   // 밝은 배경이면 검은 아이콘, 어두운 배경이면 흰 아이콘
            isAppearanceLightNavigationBars = !dark
        }
        @Suppress("DEPRECATION")
        run { a.window.statusBarColor = bg; a.window.navigationBarColor = bg }
        return root
    }
}
