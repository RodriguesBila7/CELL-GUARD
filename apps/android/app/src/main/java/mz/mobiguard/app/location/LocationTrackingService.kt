package mz.mobiguard.app.location

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import mz.mobiguard.app.MobiGuardApplication
import mz.mobiguard.app.R
import mz.mobiguard.app.core.database.PendingLocationEntity
import mz.mobiguard.app.core.network.ApiException
import mz.mobiguard.app.core.network.SubmitLocationRequest
import mz.mobiguard.app.core.network.UpdateLocationStatusRequest
import mz.mobiguard.app.tracking.LocationSyncWorker
import java.time.Instant
import java.util.UUID

class LocationTrackingService : Service() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private lateinit var fusedClient: FusedLocationProviderClient
    private lateinit var locationCallback: LocationCallback

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
        createNotificationChannel()
        locationCallback = object : LocationCallback() {
            override fun onLocationResult(result: LocationResult) {
                val location = result.lastLocation ?: return
                scope.launch { handleLocationFix(location) }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val app = application as MobiGuardApplication
        if (!app.sessionStore.trackingConsentGranted || app.sessionStore.deviceId == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, buildNotification())
        app.sessionStore.trackingActive = true

        if (!LocationHelper.hasForegroundLocationPermission(this) || !LocationHelper.isGpsEnabled(this)) {
            scope.launch { reportPermissionOrGpsStatus() }
            return START_STICKY
        }

        startLocationUpdates()
        return START_STICKY
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        val request = LocationRequest.Builder(Priority.PRIORITY_BALANCED_POWER_ACCURACY, 120_000L)
            .setMinUpdateIntervalMillis(30_000L)
            .build()
        fusedClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
    }

    private suspend fun handleLocationFix(location: Location) {
        val app = application as MobiGuardApplication
        val clientEventId = UUID.randomUUID().toString()
        val recordedAtIso = Instant.ofEpochMilli(location.time).toString()
        val fgGranted = LocationHelper.hasForegroundLocationPermission(this)
        val bgGranted = LocationHelper.hasBackgroundLocationPermission(this)
        val connectionType = LocationHelper.getConnectionType(this)
        val battery = LocationHelper.getBatteryLevel(this)

        val request = SubmitLocationRequest(
            latitude = location.latitude,
            longitude = location.longitude,
            accuracyMeters = location.accuracy,
            altitudeMeters = if (location.hasAltitude()) location.altitude else null,
            speedMps = if (location.hasSpeed()) location.speed else null,
            headingDegrees = if (location.hasBearing()) location.bearing else null,
            batteryLevel = battery,
            connectionType = connectionType,
            recordedAt = recordedAtIso,
            clientEventId = clientEventId,
            foregroundPermissionGranted = fgGranted,
            backgroundPermissionGranted = bgGranted,
        )

        if (!LocationHelper.isNetworkConnected(this)) {
            queueOffline(app, request)
            return
        }

        try {
            val token = app.sessionStore.deviceAccessToken
                ?: app.deviceOrchestrator.authenticateDeviceWithChallenge()
            app.apiClient.submitLocation(token, request)
        } catch (ex: ApiException) {
            if (ex.statusCode == 401) {
                try {
                    val freshToken = app.deviceOrchestrator.authenticateDeviceWithChallenge()
                    app.apiClient.submitLocation(freshToken, request)
                    return
                } catch (_: Exception) {
                    queueOffline(app, request)
                }
            } else if (ex.statusCode >= 500 || ex.statusCode == 429) {
                queueOffline(app, request)
            }
        } catch (_: Exception) {
            queueOffline(app, request)
        }
    }

    private suspend fun reportPermissionOrGpsStatus() {
        val app = application as MobiGuardApplication
        if (!LocationHelper.isNetworkConnected(this)) return
        try {
            val token = app.sessionStore.deviceAccessToken
                ?: app.deviceOrchestrator.authenticateDeviceWithChallenge()
            app.apiClient.updateLocationStatus(
                token,
                UpdateLocationStatusRequest(
                    foregroundPermissionGranted = LocationHelper.hasForegroundLocationPermission(this),
                    backgroundPermissionGranted = LocationHelper.hasBackgroundLocationPermission(this),
                    gpsEnabled = LocationHelper.isGpsEnabled(this),
                    connectionType = LocationHelper.getConnectionType(this),
                    recordedAt = Instant.now().toString(),
                ),
            )
        } catch (_: Exception) {
            // Do not crash service on transient connectivity failure
        }
    }

    private suspend fun queueOffline(
        app: MobiGuardApplication,
        request: SubmitLocationRequest,
    ) {
        app.database.pendingLocationDao().insert(
            PendingLocationEntity(
                clientEventId = request.clientEventId,
                latitude = request.latitude,
                longitude = request.longitude,
                accuracyMeters = request.accuracyMeters,
                altitudeMeters = request.altitudeMeters,
                speedMps = request.speedMps,
                headingDegrees = request.headingDegrees,
                batteryLevel = request.batteryLevel,
                connectionType = request.connectionType,
                recordedAtIso = request.recordedAt,
                foregroundPermissionGranted = request.foregroundPermissionGranted,
                backgroundPermissionGranted = request.backgroundPermissionGranted,
                createdAtEpochMs = System.currentTimeMillis(),
            ),
        )
        LocationSyncWorker.enqueueOneShot(this)
    }

    override fun onDestroy() {
        fusedClient.removeLocationUpdates(locationCallback)
        scope.cancel()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                getString(R.string.tracking_channel_name),
                NotificationManager.IMPORTANCE_LOW,
            )
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(getString(R.string.tracking_notification_title))
            .setContentText(getString(R.string.tracking_notification_body))
            .setOngoing(true)
            .build()
    }

    companion object {
        private const val CHANNEL_ID = "mobiguard_location_channel"
        private const val NOTIFICATION_ID = 1001

        fun start(context: Context) {
            val intent = Intent(context, LocationTrackingService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            val app = context.applicationContext as MobiGuardApplication
            app.sessionStore.trackingActive = false
            context.stopService(Intent(context, LocationTrackingService::class.java))
        }
    }
}
