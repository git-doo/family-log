package com.familylog.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.tan

// 위젯 그림 그리기: 달력 모양(달력·근무·헬스)과 지도
object WidgetRender {
    private val KST: TimeZone = TimeZone.getTimeZone("Asia/Seoul")
    private const val INK = 0xFF222222.toInt()
    private const val INK3 = 0xFF8A8A8A.toInt()
    private const val SUN = 0xFFD6336C.toInt()
    private const val SAT = 0xFF1C6DD0.toInt()
    private const val JADE = 0xFF1F7A5C.toInt()
    private const val RULE = 0xFFE6E6E6.toInt()

    private fun paint(size: Float, color: Int = INK, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size; this.color = color
        typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }

    private fun fit(p: Paint, s: String, maxW: Float): String {
        if (p.measureText(s) <= maxW) return s
        var t = s
        while (t.isNotEmpty() && p.measureText("$t…") > maxW) t = t.dropLast(1)
        return if (t.isEmpty()) "" else "$t…"
    }

    private fun hmOf(ms: Long): String = SimpleDateFormat("HH:mm", Locale.KOREA).apply { timeZone = KST }.format(Date(ms))

    // ---------- 오늘 요약 (2×2) ----------
    // 날짜 · 오늘 근무(입문~출문, 근무시간) · 걸음·수면 · 오늘 일정 · 마지막 출퇴근 기록
    fun today(c: Context, all: JSONObject?, w: Int, h: Int): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val u = min(w, h) / 100f          // 크기 기준
        val pad = 6 * u
        val now = Calendar.getInstance(KST)
        val wd = arrayOf("일", "월", "화", "수", "목", "금", "토")[now.get(Calendar.DAY_OF_WEEK) - 1]
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.KOREA).apply { timeZone = KST }.format(now.time)
        var y = pad + 11 * u
        val dow = now.get(Calendar.DAY_OF_WEEK)
        cv.drawText("${now.get(Calendar.MONTH) + 1}/${now.get(Calendar.DAY_OF_MONTH)} ($wd)", pad, y, paint(12 * u, if (dow == 1) SUN else if (dow == 7) SAT else INK, true))
        val lines = mutableListOf<Pair<String, Int>>()
        val data = all?.takeIf { it.optString("today") == today } ?: all
        // 근무
        data?.optJSONObject("work")?.let { wk ->
            val n = wk.optJSONObject("now")
            val d = wk.optJSONObject("days")?.optJSONObject(today)
            val inT = n?.optString("in").orEmpty(); val outT = n?.optString("out").orEmpty()
            val t = d?.optString("t").orEmpty()
            val span = when { inT.isNotBlank() && outT.isNotBlank() -> "$inT~$outT"; inT.isNotBlank() -> "$inT~ 근무 중"; else -> "" }
            val off = d?.optString("off").orEmpty()
            val txt = listOf(span, t.takeIf { it.isNotBlank() && it != "0:00" }, off.takeIf { it.isNotBlank() }).filterNotNull().filter { it.isNotBlank() }.joinToString(" · ")
            if (txt.isNotBlank()) lines += "🕘 $txt" to INK
        }
        // 걸음·수면
        data?.optJSONObject("health")?.optJSONObject("days")?.optJSONObject(today)?.let { hd ->
            val st = hd.optInt("s", 0); val z = hd.optInt("z", -1)
            val parts = mutableListOf<String>()
            if (st > 0) parts += "👣 ${String.format(Locale.KOREA, "%,d", st)}"
            if (z > 0) parts += "😴 ${z / 60}:${String.format(Locale.KOREA, "%02d", z % 60)}"
            if (parts.isNotEmpty()) lines += parts.joinToString("  ") to INK
        }
        // 오늘 일정
        data?.optJSONObject("cal")?.optJSONObject("days")?.optJSONObject(today)?.let { cd ->
            cd.optString("h").takeIf { it.isNotBlank() }?.let { lines += "🎌 $it" to SUN }
            val ev = cd.optJSONArray("ev")
            if (ev != null) for (i in 0 until minOf(ev.length(), 3)) lines += "• ${ev.optString(i)}" to JADE
        }
        if (lines.isEmpty()) lines += (if (all == null) "앱을 한 번 열면 채워져요" else "오늘은 아직 기록이 없어요") to INK3
        val lp = 9.5f * u
        y += 6 * u
        for ((t, col) in lines) {
            y += lp * 1.45f
            if (y > h - 14 * u) break
            val p = paint(lp, col)
            cv.drawText(fit(p, t, w - pad * 2), pad, y, p)
        }
        // 맨 아래: 마지막 출퇴근 기록
        val last = c.getSharedPreferences("lifelog", Context.MODE_PRIVATE).getString("punch_last", "") ?: ""
        Regex("(입문|출문) (\\d\\d:\\d\\d)").find(last)?.let {
            val p = paint(8.5f * u, INK3)
            cv.drawText(fit(p, "마지막 기록 ${it.groupValues[1]} ${it.groupValues[2]}", w - pad * 2), pad, h - pad, p)
        }
        return bmp
    }

    // ---------- 달력 모양 위젯 ----------
    fun month(c: Context, kind: String, all: JSONObject, w: Int, h: Int): Bitmap? {
        val key = when (kind) { "work" -> "work"; "health" -> "health"; else -> "cal" }
        val d = all.optJSONObject(key) ?: return null
        val y = d.optInt("y"); val m = d.optInt("m")
        if (y == 0 || m == 0) return null
        val days = d.optJSONObject("days") ?: JSONObject()
        val today = all.optString("today")
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        val pad = w * 0.025f
        val unit = min(w / 22f, h / 15f)

        // 제목 줄
        val title = when (kind) { "work" -> "${m}월 근무"; "health" -> "${m}월 헬스"; else -> "${y}년 ${m}월" }
        val tp = paint(unit * 1.15f, INK, true)
        var top = pad + tp.textSize
        cv.drawText(title, pad, top, tp)
        val sp = paint(unit * 0.72f, INK3)
        val updated = "${hmOf(all.optLong("at", System.currentTimeMillis()))} 기준"
        cv.drawText(updated, w - pad - sp.measureText(updated), top, sp)
        val head = d.optString("head")
        val avg = d.optString("avg")
        val sub = listOf(head, avg).filter { it.isNotBlank() }
        val subP = paint(unit * 0.78f, JADE, true)
        for (s in sub) {
            top += subP.textSize * 1.25f
            cv.drawText(fit(subP, s, w - 2 * pad), pad, top, subP)
        }
        top += unit * 0.5f

        // 요일 줄 (일요일부터)
        val wk = listOf("일", "월", "화", "수", "목", "금", "토")
        val colW = (w - 2 * pad) / 7f
        val wp = paint(unit * 0.7f, INK3, true)
        top += wp.textSize
        for (i in 0..6) {
            wp.color = when (i) { 0 -> SUN; 6 -> SAT; else -> INK3 }
            val tx = wk[i]
            cv.drawText(tx, pad + colW * i + (colW - wp.measureText(tx)) / 2, top, wp)
        }
        top += unit * 0.35f

        // 칸
        val cal = Calendar.getInstance(KST).apply { clear(); set(y, m - 1, 1) }
        val first = cal.get(Calendar.DAY_OF_WEEK) - 1
        val nDays = cal.getActualMaximum(Calendar.DAY_OF_MONTH)
        val rows = (first + nDays + 6) / 7
        val rowH = (h - pad - top) / rows
        val line = Paint().apply { color = RULE; strokeWidth = 1f }
        val numP = paint(min(rowH * 0.3f, unit * 0.85f), INK, true)
        val smallP = paint(min(rowH * 0.24f, unit * 0.66f), INK)
        val bigP = paint(min(rowH * 0.34f, unit * 0.95f), INK, true)
        for (r in 0..rows) cv.drawLine(pad, top + r * rowH, w - pad, top + r * rowH, line)
        for (i in 0 until nDays) {
            val pos = first + i
            val col = pos % 7; val row = pos / 7
            val x = pad + col * colW; val yTop = top + row * rowH
            val date = String.format(Locale.US, "%04d-%02d-%02d", y, m, i + 1)
            val info = days.optJSONObject(date)
            val holName = info?.optString("h").orEmpty()
            val isHol = col == 0 || holName.isNotBlank() || (info?.optInt("hol") ?: 0) == 1 && col == 0
            // 배경 (근무: 시간 많을수록 진하게)
            if (kind == "work" && info != null) {
                val lv = info.optInt("lv")
                val bg = when (lv) { 1 -> 0x2236B37E; 2 -> 0x33F2B84B; 3 -> 0x44F08C3C; 4 -> 0x55E8590C; else -> 0 }
                if (bg != 0) cv.drawRoundRect(RectF(x + 2, yTop + 2, x + colW - 2, yTop + rowH - 2), 8f, 8f, Paint().apply { color = bg })
            }
            // 날짜 숫자 (오늘은 초록 동그라미)
            val num = "${i + 1}"
            val nx = x + numP.textSize * 0.35f
            val ny = yTop + numP.textSize * 1.05f
            if (date == today) {
                val rr = numP.textSize * 0.72f
                cv.drawCircle(nx + numP.measureText(num) / 2, ny - numP.textSize * 0.36f, rr, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = JADE })
                numP.color = Color.WHITE
            } else numP.color = if (isHol) SUN else if (col == 6) SAT else INK
            cv.drawText(num, nx, ny, numP)
            if (info == null) continue
            val innerW = colW - 6
            var ly = ny + smallP.textSize * 1.15f
            when (kind) {
                "work" -> {
                    val t = info.optString("t")
                    val off = info.optString("off")
                    if (t.isNotBlank()) {
                        bigP.color = INK
                        cv.drawText(fit(bigP, t, innerW), x + (colW - bigP.measureText(fit(bigP, t, innerW))) / 2, yTop + rowH * 0.66f, bigP)
                    } else if (off.isNotBlank()) {
                        smallP.color = 0xFF6F42C1.toInt()
                        cv.drawText(fit(smallP, off, innerW), x + 3, yTop + rowH * 0.66f, smallP)
                    }
                    if (!info.isNull("p") && rowH > smallP.textSize * 3.2f) {
                        val p = "${info.optDouble("p")}%"
                        smallP.color = JADE
                        cv.drawText(fit(smallP, p, innerW), x + colW - 3 - smallP.measureText(fit(smallP, p, innerW)), yTop + rowH - smallP.textSize * 0.35f, smallP)
                    }
                }
                "health" -> {
                    val s = info.optInt("s", 0)
                    val z = if (info.isNull("z")) -1 else info.optInt("z")
                    if (s > 0) {
                        smallP.color = 0xFF2B8A3E.toInt()
                        val t = if (s >= 10000) String.format(Locale.US, "%.1f만", s / 10000f) else String.format(Locale.US, "%.1fk", s / 1000f)
                        cv.drawText(fit(smallP, "👣$t", innerW), x + 3, ly, smallP); ly += smallP.textSize * 1.15f
                    }
                    if (z >= 0 && ly < yTop + rowH) {
                        smallP.color = if (z < 360) SUN else if (z >= 450) 0xFF1C6DD0.toInt() else INK
                        cv.drawText(fit(smallP, "💤${z / 60}:${String.format(Locale.US, "%02d", z % 60)}", innerW), x + 3, ly, smallP)
                    }
                }
                else -> {
                    if (holName.isNotBlank()) {
                        smallP.color = SUN
                        cv.drawText(fit(smallP, holName, innerW), x + 3, ly, smallP); ly += smallP.textSize * 1.12f
                    }
                    val ev = info.optJSONArray("ev")
                    smallP.color = INK
                    if (ev != null) {
                        var k = 0
                        while (k < ev.length() && ly <= yTop + rowH - 2) {
                            val left = ev.length() - k
                            val canMore = ly + smallP.textSize * 1.12f <= yTop + rowH - 2
                            val t = if (!canMore && left > 1) "+$left" else ev.optString(k)
                            cv.drawText(fit(smallP, t, innerW), x + 3, ly, smallP)
                            ly += smallP.textSize * 1.12f; k++
                            if (!canMore) break
                        }
                    }
                    val pl = info.optInt("pl", 0)
                    if (pl > 0) {
                        val dp = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFE8590C.toInt() }
                        cv.drawCircle(x + colW - numP.textSize * 0.4f, ny - numP.textSize * 0.36f, numP.textSize * 0.2f, dp)
                    }
                }
            }
        }
        return bmp
    }

    // ---------- 지도 위젯 ----------
    fun fetchTrack(c: Context): JSONObject? {
        val t = Net.track(c) ?: return null
        val r = Net.request("${t.first}/w/track", "GET", null, Net.bearer(t.second))
        val j = r.json() ?: return null
        if (!r.ok) return null
        j.put("fetched", System.currentTimeMillis())
        Prefs.setMapCache(c, j.toString())
        return j
    }

    fun mapFromCache(c: Context, w: Int, h: Int): Bitmap? {
        val j = Prefs.mapCache(c) ?: return null
        return map(c, j, w, h, offline = true)
    }

    private fun lon2x(lon: Double, z: Int) = (lon + 180.0) / 360.0 * (256 shl z)
    private fun lat2y(lat: Double, z: Int): Double {
        val r = Math.toRadians(lat)
        return (1.0 - ln(tan(r) + 1.0 / kotlin.math.cos(r)) / PI) / 2.0 * (256 shl z)
    }

    private fun tile(c: Context, z: Int, x: Int, y: Int, offline: Boolean): Bitmap? {
        val n = 1 shl z
        val xx = ((x % n) + n) % n
        if (y < 0 || y >= n) return null
        val f = File(c.cacheDir, "tiles/$z/$xx/$y.png")
        if (f.exists() && (offline || System.currentTimeMillis() - f.lastModified() < 30L * 86400_000)) return BitmapFactory.decodeFile(f.absolutePath)
        if (offline) return null
        return try {
            val con = URL("https://tile.openstreetmap.org/$z/$xx/$y.png").openConnection() as HttpURLConnection
            con.setRequestProperty("User-Agent", "LifeLogFamilyApp/${BuildConfig.VERSION_NAME} (personal use)")
            con.connectTimeout = 10000; con.readTimeout = 15000
            val bytes = con.inputStream.use { it.readBytes() }
            con.disconnect()
            f.parentFile?.mkdirs(); f.writeBytes(bytes)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        } catch (e: Exception) {
            if (f.exists()) BitmapFactory.decodeFile(f.absolutePath) else null
        }
    }

    fun map(c: Context, j: JSONObject, w: Int, h: Int, offline: Boolean = false): Bitmap {
        val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        cv.drawColor(0xFFF1EFE9.toInt())
        val unit = min(w / 22f, h / 15f)
        val arr = j.optJSONArray("pts")
        val pts = ArrayList<Triple<Long, Double, Double>>()
        if (arr != null) for (i in 0 until arr.length()) {
            val p = arr.optJSONArray(i) ?: continue
            pts += Triple(p.optLong(0), p.optDouble(1), p.optDouble(2))
        }
        val label = paint(unit * 0.85f, INK, true)
        if (pts.isEmpty()) {
            val s = "오늘 기록된 동선이 아직 없어요"
            cv.drawText(s, (w - label.measureText(s)) / 2, h / 2f, label)
            return bmp
        }
        val scale = (w / 420f).coerceIn(1f, 2.2f)
        val minLat = pts.minOf { it.second }; val maxLat = pts.maxOf { it.second }
        val minLon = pts.minOf { it.third }; val maxLon = pts.maxOf { it.third }
        var z = 17
        while (z > 3) {
            val dx = (lon2x(maxLon, z) - lon2x(minLon, z)) * scale
            val dy = (lat2y(minLat, z) - lat2y(maxLat, z)) * scale
            if (dx <= w * 0.8 && dy <= h * 0.72) break
            z--
        }
        val cx = (lon2x(minLon, z) + lon2x(maxLon, z)) / 2
        val cy = (lat2y(minLat, z) + lat2y(maxLat, z)) / 2
        // 화면 왼쪽 위의 세계 좌표
        val ox = cx - w / 2.0 / scale
        val oy = cy - h / 2.0 / scale + unit * 0.6 / scale
        val tx0 = floor(ox / 256).toInt(); val ty0 = floor(oy / 256).toInt()
        val tx1 = floor((ox + w / scale) / 256).toInt(); val ty1 = floor((oy + h / scale) / 256).toInt()
        val tp = Paint(Paint.FILTER_BITMAP_FLAG)
        for (tx in tx0..tx1) for (ty in ty0..ty1) {
            val b = tile(c, z, tx, ty, offline) ?: continue
            val left = ((tx * 256 - ox) * scale).toFloat(); val topY = ((ty * 256 - oy) * scale).toFloat()
            cv.drawBitmap(b, null, RectF(left, topY, left + 256 * scale.toFloat(), topY + 256 * scale.toFloat()), tp)
        }
        fun sx(lon: Double) = ((lon2x(lon, z) - ox) * scale).toFloat()
        fun sy(lat: Double) = ((lat2y(lat, z) - oy) * scale).toFloat()
        val path = Path()
        pts.forEachIndexed { i, p -> if (i == 0) path.moveTo(sx(p.third), sy(p.second)) else path.lineTo(sx(p.third), sy(p.second)) }
        cv.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 7f * scale; color = 0x88FFFFFF.toInt(); strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND })
        cv.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 4f * scale; color = 0xFFE8590C.toInt(); strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND })
        val f = pts.first(); val l = pts.last()
        cv.drawCircle(sx(f.third), sy(f.second), 6f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF2B8A3E.toInt() })
        cv.drawCircle(sx(l.third), sy(l.second), 9f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE })
        cv.drawCircle(sx(l.third), sy(l.second), 6.5f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFD6336C.toInt() })
        // 위쪽 안내 띠
        val day = j.optString("day")
        val head = "${day.drop(5).replace('-', '.')} 동선 · 마지막 ${hmOf(l.first * 1000)}"
        val bar = Paint().apply { color = 0xE6FFFFFF.toInt() }
        cv.drawRect(0f, 0f, w.toFloat(), label.textSize * 1.6f, bar)
        cv.drawText(fit(label, head, w - 16f), 10f, label.textSize * 1.15f, label)
        val att = "© OpenStreetMap"
        val ap = paint(unit * 0.5f, INK3)
        cv.drawText(att, w - ap.measureText(att) - 6, h - 6f, ap)
        return bmp
    }

    @Suppress("unused") private fun y2lat(y: Double, z: Int): Double {
        val n = PI - 2.0 * PI * y / (256 shl z)
        return Math.toDegrees(atan(0.5 * (exp(n) - exp(-n))))
    }

    @Suppress("unused") private fun clampF(v: Float) = max(0f, v)
}
