package mz.mobiguard.app

import android.app.Application
import mz.mobiguard.app.core.database.MobiGuardDatabase
import mz.mobiguard.app.core.device.DeviceIdentityOrchestrator
import mz.mobiguard.app.core.network.MobiGuardApiClient
import mz.mobiguard.app.core.security.DeviceKeyStoreManager
import mz.mobiguard.app.core.security.SecureSessionStore

class MobiGuardApplication : Application() {
    lateinit var sessionStore: SecureSessionStore
        private set
    lateinit var keyStoreManager: DeviceKeyStoreManager
        private set
    lateinit var apiClient: MobiGuardApiClient
        private set
    lateinit var database: MobiGuardDatabase
        private set
    lateinit var deviceOrchestrator: DeviceIdentityOrchestrator
        private set

    override fun onCreate() {
        super.onCreate()
        sessionStore = SecureSessionStore(this)
        keyStoreManager = DeviceKeyStoreManager()
        apiClient = MobiGuardApiClient(sessionStore)
        database = MobiGuardDatabase.getInstance(this)
        deviceOrchestrator = DeviceIdentityOrchestrator(
            sessionStore = sessionStore,
            keyStoreManager = keyStoreManager,
            apiClient = apiClient,
        )
    }
}
