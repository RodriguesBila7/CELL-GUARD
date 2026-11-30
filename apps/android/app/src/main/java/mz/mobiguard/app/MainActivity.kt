package mz.mobiguard.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import mz.mobiguard.app.ui.screens.AuthScreen
import mz.mobiguard.app.ui.screens.DeviceDashboardScreen
import mz.mobiguard.app.ui.theme.MobiGuardTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = application as MobiGuardApplication

        setContent {
            MobiGuardTheme {
                var authenticated by remember {
                    mutableStateOf(app.sessionStore.userAccessToken != null)
                }

                if (!authenticated) {
                    AuthScreen(
                        app = app,
                        onAuthenticated = { authenticated = true },
                    )
                } else {
                    DeviceDashboardScreen(
                        app = app,
                        onLoggedOut = { authenticated = false },
                    )
                }
            }
        }
    }
}
