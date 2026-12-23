package com.familylog.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

// 바탕화면 위젯. 위젯 목록에 종류별로 따로 보여요 (달력·근무·헬스·동선 지도·오늘 요약·출퇴근 버튼)
open class LifeWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(c, m, it) }
        if (ids.any { kindOf(c, it) == "map" }) WidgetWork.now(c)
    }

    override fun onAppWidgetOptionsChanged(c: Context, m: AppWidgetManager, id: Int, o: Bundle) {
        render(c, m, id)
        if (kindOf(c, id) == "map") WidgetWork.now(c)
    }

    override fun onEnabled(c: Context) = WidgetWork.schedule(c)

    companion object {
        val KINDS = listOf("cal" to "📅 달력", "work" to "🕘 근무 달력", "health" to "💤 헬스 달력 (걸음·수면)", "map" to "🗺️ 오늘 동선 지도")

        // 위젯 종류마다 따로 등록한 이름표
        val PROVIDERS: List<Pair<Class<out LifeWidget>, String>> = listOf(
            CalWidget::class.java to "cal", WorkWidget::class.java to "work", HealthWidget::class.java to "health",
            MapWidget::class.java to "map", TodayWidget::class.java to "today", PunchWidget::class.java to "punch",
        )

        fun kindOf(c: Context, id: Int): String {
            val cls = runCatching { AppWidgetManager.getInstance(c).getAppWidgetInfo(id)?.provider?.className }.getOrNull()
            return PROVIDERS.firstOrNull { it.first.name == cls }?.second ?: Prefs.widgetKind(c, id)
        }

        fun ids(c: Context): IntArray {
            val m = AppWidgetManager.getInstance(c)
            return (PROVIDERS.map { it.first } + LifeWidget::class.java).flatMap { m.getAppWidgetIds(ComponentName(c, it)).toList() }.toIntArray()
        }

        fun updateAll(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            ids(c).forEach { render(c, m, it) }
        }

        // 위젯 크기(dp) → 그림 크기(px)
        fun sizePx(c: Context, m: AppWidgetManager, id: Int): Pair<Int, Int> {
            val o = m.getAppWidgetOptions(id)
            val portrait = c.resources.configuration.orientation != android.content.res.Configuration.ORIENTATION_LANDSCAPE
            val wDp = (if (portrait) o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) else o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH)).takeIf { it > 0 } ?: 250
            val hDp = (if (portrait) o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) else o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT)).takeIf { it > 0 } ?: 180
            val d = c.resources.displayMetrics.density.coerceAtMost(2.6f)
            var w = (wDp * d).toInt(); var h = (hDp * d).toInt()
            val cap = 1100f / maxOf(w, h)
            if (cap < 1f) { w = (w * cap).toInt(); h = (h * cap).toInt() }
            return w.coerceAtLeast(200) to h.coerceAtLeast(150)
        }

        fun render(c: Context, m: AppWidgetManager, id: Int, mapBitmap: Bitmap? = null) {
            val kind = kindOf(c, id)
            if (kind == "punch") {
                // 출퇴근 버튼: 누르면 바로 지금 시각으로 입문/출문 기록
                val v = RemoteViews(c.packageName, R.layout.widget_punch)
                val last = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE).getString("punch_last", "") ?: ""
                val t = Regex("(입문|출문) (\\d\\d:\\d\\d)").find(last)?.let { "${it.groupValues[1]} ${it.groupValues[2]}" } ?: "출퇴근"
                v.setTextViewText(R.id.punch_label, t)
                val pi = Intent(c, PunchActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, 9000 + id, pi, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                m.updateAppWidget(id, v)
                return
            }
            val (w, h) = sizePx(c, m, id)
            val views = RemoteViews(c.packageName, R.layout.widget)
            val bmp: Bitmap? = when (kind) {
                "today" -> WidgetRender.today(c, Prefs.widgetData(c), w, h)
                "map" -> mapBitmap ?: WidgetRender.mapFromCache(c, w, h)
                else -> Prefs.widgetData(c)?.let { WidgetRender.month(c, kind, it, w, h) }
            }
            if (bmp != null) {
                views.setImageViewBitmap(R.id.img, bmp)
                views.setViewVisibility(R.id.msg, View.GONE)
            } else {
                views.setViewVisibility(R.id.msg, View.VISIBLE)
                views.setTextViewText(
                    R.id.msg,
                    when {
                        kind == "map" && Net.track(c) == null -> "앱을 한 번 열어 주세요.\n그다음 동선 지도가 나와요."
                        kind == "map" -> "동선을 불러오는 중이에요…"
                        kind == "work" -> "앱을 한 번 열면 근무 달력이 채워져요.\n(관리자 계정만 볼 수 있어요)"
                        else -> "앱을 한 번 열면 위젯이 채워져요"
                    }
                )
            }
            val tab = "schedule"
            val i = Intent(c, MainActivity::class.java).putExtra("tab", tab).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            views.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            m.updateAppWidget(id, views)
        }
    }
}

class CalWidget : LifeWidget()
class WorkWidget : LifeWidget()
class HealthWidget : LifeWidget()
class MapWidget : LifeWidget()
class TodayWidget : LifeWidget()
class PunchWidget : LifeWidget()
