package com.familylog.app

import android.annotation.SuppressLint
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.location.Location
import android.os.BatteryManager
import android.os.Build
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.familylog.app.Prefs.lastFix
import org.json.JSONArray
import org.json.JSONObject
import kotlin.concurrent.thread

// OwnTracks 대신 이 앱이 위치를 서버로 보내요. 보내는 모양·주소(/pub)는 OwnTracks와 같아서 서버는 그대로예요.
//  · 2분마다 또는 30m 움직일 때 위치를 받고, 가만히 있어도 15분에 한 번은 보내요
//  · 인터넷이 안 되면 모아 뒀다가 다음에 한꺼번에 보내요
class LocationService : Service() {
    private val client by lazy { LocationServices.getFusedLocationProviderClient(this) }
    private val queue = mutableListOf<JSONObject>()
    private val lock = Any()

    private val callback = object : LocationCallback() {
        override fun onLocationResult(r: LocationResult) {
            for (loc in r.locations) enqueue(loc, "c")
            flush()
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        Notify.channels(this)
        loadQueue()
    }

    @SuppressLint("MissingPermission")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val n = NotificationCompat.Builder(this, Notify.CH_LOC)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle("위치 기록 중")
            .setContentText("우리가족 기록장이 동선을 기록하고 있어요")
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .setContentIntent(Notify.openApp(this))
            .build()
        if (Build.VERSION.SDK_INT >= 29) startForeground(2001, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
        else startForeground(2001, n)
        if (!hasPermission(this)) {
            stopSelf()
            return START_NOT_STICKY
        }
        val req = LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 2 * 60_000L)
            .setMinUpdateDistanceMeters(30f)
            .setMinUpdateIntervalMillis(60_000L)
            .setMaxUpdateDelayMillis(15 * 60_000L)
            .build()
        runCatching { client.removeLocationUpdates(callback) }
        client.requestLocationUpdates(req, callback, Looper.getMainLooper())
        // 가만히 있어도 15분에 한 번은 지금 위치를 보내요
        heartbeat()
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun heartbeat() {
        thread(isDaemon = true) {
            while (running) {
                Thread.sleep(15 * 60_000L)
                if (!running) break
                if (System.currentTimeMillis() - lastFix > 14 * 60_000L)
                    client.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null)
                        .addOnSuccessListener { it?.let { l -> enqueue(l, "p"); flush() } }
            }
        }
    }

    @Volatile private var running = true

    override fun onDestroy() {
        running = false
        runCatching { client.removeLocationUpdates(callback) }
        saveQueue()
        super.onDestroy()
    }

    private fun battery(): Int = runCatching { (getSystemService(BATTERY_SERVICE) as BatteryManager).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) }.getOrDefault(-1)

    private fun enqueue(l: Location, trig: String) {
        lastFix = System.currentTimeMillis()
        val o = JSONObject()
            .put("_type", "location")
            .put("lat", l.latitude)
            .put("lon", l.longitude)
            .put("tst", l.time / 1000)
            .put("acc", l.accuracy.toInt())
            .put("t", trig)
            .put("tid", "ap")
        if (l.hasSpeed()) o.put("vel", (l.speed * 3.6).toInt())
        if (l.hasAltitude()) o.put("alt", l.altitude.toInt())
        val b = battery(); if (b >= 0) o.put("batt", b)
        runCatching { WidgetWork.addLocal(applicationContext, l.time / 1000, l.latitude, l.longitude) }
        synchronized(lock) {
            queue.add(o)
            while (queue.size > 800) queue.removeAt(0)
        }
    }

    @Volatile private var sending = false

    private fun flush() {
        if (sending) return
        val t = Net.track(this) ?: return
        sending = true
        thread {
            try {
                while (true) {
                    val next = synchronized(lock) { queue.firstOrNull() } ?: break
                    val r = Net.request("${t.first}/pub", "POST", next.toString(), Net.basic(t.third, t.second))
                    if (r.ok || r.code in 400..499 && r.code != 429) synchronized(lock) { if (queue.isNotEmpty()) queue.removeAt(0) }
                    else break
                }
            } finally {
                sending = false
                saveQueue()
            }
        }
    }

    private fun saveQueue() {
        val a = JSONArray(); synchronized(lock) { queue.forEach { a.put(it) } }
        getSharedPreferences("lifelog", MODE_PRIVATE).edit().putString("loc_queue", a.toString()).apply()
    }

    private fun loadQueue() {
        val s = getSharedPreferences("lifelog", MODE_PRIVATE).getString("loc_queue", null) ?: return
        runCatching { val a = JSONArray(s); synchronized(lock) { for (i in 0 until a.length()) queue.add(a.getJSONObject(i)) } }
    }

    companion object {
        fun hasPermission(c: Context) =
            ContextCompat.checkSelfPermission(c, android.Manifest.permission.ACCESS_FINE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(c, android.Manifest.permission.ACCESS_COARSE_LOCATION) == android.content.pm.PackageManager.PERMISSION_GRANTED

        fun start(c: Context) {
            if (!hasPermission(c) || Net.track(c) == null) return
            ContextCompat.startForegroundService(c, Intent(c, LocationService::class.java))
        }

        fun stop(c: Context) {
            c.stopService(Intent(c, LocationService::class.java))
        }
    }
}
