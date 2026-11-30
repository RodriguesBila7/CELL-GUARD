package mz.mobiguard.app.tracking

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import mz.mobiguard.app.MobiGuardApplication
import mz.mobiguard.app.core.network.ApiException
import mz.mobiguard.app.core.network.SubmitLocationRequest

class LocationSyncWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val app = applicationContext as MobiGuardApplication
        if (!app.sessionStore.trackingConsentGranted || app.sessionStore.deviceId == null) {
            return Result.success()
        }

        val dao = app.database.pendingLocationDao()
        val batch = dao.getOldestBatch(25)
        if (batch.isEmpty()) {
            return Result.success()
        }

        var token = try {
            app.sessionStore.deviceAccessToken
                ?: app.deviceOrchestrator.authenticateDeviceWithChallenge()
        } catch (_: Exception) {
            return Result.retry()
        }

        for (item in batch) {
            val payload = SubmitLocationRequest(
                latitude = item.latitude,
                longitude = item.longitude,
                accuracyMeters = item.accuracyMeters,
                altitudeMeters = item.altitudeMeters,
                speedMps = item.speedMps,
                headingDegrees = item.headingDegrees,
                batteryLevel = item.batteryLevel,
                connectionType = item.connectionType,
                recordedAt = item.recordedAtIso,
                clientEventId = item.clientEventId,
                foregroundPermissionGranted = item.foregroundPermissionGranted,
                backgroundPermissionGranted = item.backgroundPermissionGranted,
            )

            try {
                app.apiClient.submitLocation(token, payload)
                dao.deleteById(item.clientEventId)
            } catch (ex: ApiException) {
                if (ex.statusCode == 401) {
                    token = try {
                        app.deviceOrchestrator.authenticateDeviceWithChallenge()
                    } catch (_: Exception) {
                        return Result.retry()
                    }
                    try {
                        app.apiClient.submitLocation(token, payload)
                        dao.deleteById(item.clientEventId)
                    } catch (_: Exception) {
                        return Result.retry()
                    }
                } else if (ex.statusCode in 400..499 && ex.statusCode != 429) {
                    // Drop permanently invalid payload rather than blocking queue forever.
                    dao.deleteById(item.clientEventId)
                } else {
                    return Result.retry()
                }
            } catch (_: Exception) {
                return Result.retry()
            }
        }

        return Result.success()
    }

    companion object {
        private const val WORK_NAME = "mobiguard_location_sync"

        fun enqueueOneShot(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = OneTimeWorkRequestBuilder<LocationSyncWorker>()
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                WORK_NAME,
                ExistingWorkPolicy.KEEP,
                request,
            )
        }
    }
}
