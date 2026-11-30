package mz.mobiguard.app.tracking

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import mz.mobiguard.app.MobiGuardApplication
import mz.mobiguard.app.location.LocationTrackingService

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Intent.ACTION_BOOT_COMPLETED) return

        val app = context.applicationContext as MobiGuardApplication
        val shouldResume =
            app.sessionStore.trackingActive &&
                app.sessionStore.trackingConsentGranted &&
                app.sessionStore.deviceId != null

        if (shouldResume) {
            LocationSyncWorker.enqueueOneShot(context)
            LocationTrackingService.start(context)
        }
    }
}
