package mz.mobiguard.app.core.database

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(entities = [PendingLocationEntity::class], version = 1, exportSchema = false)
abstract class MobiGuardDatabase : RoomDatabase() {
    abstract fun pendingLocationDao(): PendingLocationDao

    companion object {
        @Volatile
        private var INSTANCE: MobiGuardDatabase? = null

        fun getInstance(context: Context): MobiGuardDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    MobiGuardDatabase::class.java,
                    "mobiguard_local.db",
                ).build().also { INSTANCE = it }
            }
        }
    }
}
