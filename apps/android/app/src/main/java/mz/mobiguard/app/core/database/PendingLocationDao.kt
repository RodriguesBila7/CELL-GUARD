package mz.mobiguard.app.core.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface PendingLocationDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(location: PendingLocationEntity)

    @Query("SELECT * FROM pending_locations ORDER BY createdAtEpochMs ASC LIMIT :limit")
    suspend fun getOldestBatch(limit: Int = 25): List<PendingLocationEntity>

    @Query("DELETE FROM pending_locations WHERE clientEventId = :clientEventId")
    suspend fun deleteById(clientEventId: String)

    @Query("SELECT COUNT(*) FROM pending_locations")
    suspend fun countPending(): Int
}
