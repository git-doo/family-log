package com.familylog.app

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

// 위젯을 놓을 때(또는 길게 눌러 다시 고를 때) 무엇을 보여 줄지 골라요
class WidgetConfigActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        setResult(RESULT_CANCELED, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        val d = resources.displayMetrics.density
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((20 * d).toInt(), (28 * d).toInt(), (20 * d).toInt(), (20 * d).toInt())
            setBackgroundColor(Color.WHITE)
        }
        box.addView(TextView(this).apply {
            text = "위젯에 무엇을 보여 줄까요?"
            textSize = 20f; setTextColor(Color.parseColor("#222222"))
            setPadding(0, 0, 0, (16 * d).toInt())
        })
        val now = Prefs.widgetKind(this, id)
        for ((k, label) in LifeWidget.KINDS) {
            box.addView(Button(this).apply {
                text = if (k == now) "$label  ✓" else label
                textSize = 17f
                gravity = Gravity.START or Gravity.CENTER_VERTICAL
                isAllCaps = false
                setOnClickListener {
                    Prefs.setWidgetKind(this@WidgetConfigActivity, id, k)
                    val m = AppWidgetManager.getInstance(this@WidgetConfigActivity)
                    LifeWidget.render(this@WidgetConfigActivity, m, id)
                    if (k == "map") WidgetWork.now(this@WidgetConfigActivity)
                    WidgetWork.schedule(this@WidgetConfigActivity)
                    setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id))
                    finish()
                }
            })
        }
        box.addView(TextView(this).apply {
            text = "\n위젯을 길게 누르면 언제든 다시 고를 수 있어요. 달력·근무·헬스는 앱을 열 때마다, 지도는 15분마다(이 앱이 위치를 기록 중이면 움직일 때마다) 새로 그려요."
            textSize = 13f; setTextColor(Color.parseColor("#777777"))
        })
        setContentView(Bars.wrap(this, ScrollView(this).apply { addView(box) }))
    }
}
