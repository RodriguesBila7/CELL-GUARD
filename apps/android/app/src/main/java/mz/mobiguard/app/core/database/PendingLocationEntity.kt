package mz.mobiguard.app.core.database

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "pending_locations")
data class PendingLocationEntity(
    @PrimaryKey val clientEventId: String,
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Float,
    val altitudeMeters: Double?,
    val speedMps: Float?,
    val headingDegrees: Float?,
    val batteryLevel: Int?,
    val connectionType: String,
    val recordedAtIso: String,
    val foregroundPermissionGranted: Boolean,
    val backgroundPermissionGranted: Boolean,
    val createdAtEpochMs: Long,
)
