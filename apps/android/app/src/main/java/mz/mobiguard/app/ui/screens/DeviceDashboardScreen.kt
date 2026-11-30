package mz.mobiguard.app.ui.screens

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mz.mobiguard.app.MobiGuardApplication
import mz.mobiguard.app.location.LocationHelper
import mz.mobiguard.app.location.LocationTrackingService
import mz.mobiguard.app.tracking.LocationSyncWorker

@Composable
fun DeviceDashboardScreen(
    app: MobiGuardApplication,
    onLoggedOut: () -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var deviceCode by remember { mutableStateOf(app.sessionStore.deviceCode) }
    var trackingConsent by remember { mutableStateOf(app.sessionStore.trackingConsentGranted) }
    var trackingActive by remember { mutableStateOf(app.sessionStore.trackingActive) }
    var fgGranted by remember { mutableStateOf(LocationHelper.hasForegroundLocationPermission(context)) }
    var bgGranted by remember { mutableStateOf(LocationHelper.hasBackgroundLocationPermission(context)) }
    var gpsEnabled by remember { mutableStateOf(LocationHelper.isGpsEnabled(context)) }
    var pendingQueueCount by remember { mutableIntStateOf(0) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    fun refreshLocalState() {
        fgGranted = LocationHelper.hasForegroundLocationPermission(context)
        bgGranted = LocationHelper.hasBackgroundLocationPermission(context)
        gpsEnabled = LocationHelper.isGpsEnabled(context)
        trackingActive = app.sessionStore.trackingActive
        deviceCode = app.sessionStore.deviceCode
        scope.launch {
            pendingQueueCount = app.database.pendingLocationDao().countPending()
        }
    }

    LaunchedEffect(Unit) { refreshLocalState() }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) {
        refreshLocalState()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column {
                Text(
                    text = "MobiGuard Mobile",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = app.sessionStore.userPhone ?: "",
                    style = MaterialTheme.typography.bodySmall,
                )
            }
            OutlinedButton(
                onClick = {
                    LocationTrackingService.stop(context)
                    app.sessionStore.clearSession()
                    onLoggedOut()
                },
            ) {
                Text("Sair")
            }
        }

        if (statusMessage != null) {
            Surface(
                tonalElevation = 1.dp,
                shape = MaterialTheme.shapes.small,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = statusMessage!!,
                    modifier = Modifier.padding(12.dp),
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }

        Surface(
            tonalElevation = 1.dp,
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "1. Identidade Criptográfica do Equipamento",
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = if (deviceCode != null) {
                        "Device ID registado: $deviceCode (chave protegida em Android Keystore)"
                    } else {
                        "Este telemóvel ainda não foi associado à sua conta."
                    },
                    style = MaterialTheme.typography.bodySmall,
                )

                Row(verticalAlignment = Alignment.CenterVertically) {
                    Checkbox(
                        checked = trackingConsent,
                        onCheckedChange = {
                            trackingConsent = it
                            app.sessionStore.trackingConsentGranted = it
                        },
                    )
                    Text(
                        text = "Autorizo de forma transparente o envio da localização GPS para protecção e recuperação.",
                        style = MaterialTheme.typography.bodySmall,
                    )
                }

                Button(
                    onClick = {
                        scope.launch {
                            busy = true
                            statusMessage = null
                            try {
                                val code = app.deviceOrchestrator.registerCurrentDevice(trackingConsent)
                                deviceCode = code
                                statusMessage = "Equipamento $code registado e autenticado via Keystore."
                                refreshLocalState()
                            } catch (ex: Exception) {
                                statusMessage = ex.message ?: "Erro ao registar dispositivo"
                            } finally {
                                busy = false
                            }
                        }
                    },
                    enabled = !busy && trackingConsent && deviceCode == null,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(if (deviceCode == null) "Registar dispositivo" else "Dispositivo registado")
                }
            }
        }

        Surface(
            tonalElevation = 1.dp,
            shape = MaterialTheme.shapes.medium,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "2. Permissões e GPS (Transparente)",
                    fontWeight = FontWeight.SemiBold,
                )
                Text("Localização em uso: ${if (fgGranted) "Autorizada" else "Em falta"}")
                Text("Localização em 2.º plano: ${if (bgGranted) "Autorizada" else "Opcional / Em falta"}")
                Text("Sensor GPS do sistema: ${if (gpsEnabled) "Ligado" else "Desligado"}")

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = {
                            val perms = mutableListOf(
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION,
                            )
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                perms.add(Manifest.permission.POST_NOTIFICATIONS)
                            }
                            permissionLauncher.launch(perms.toTypedArray())
                        },
                    ) {
                        Text("Pedir localização")
                    }

                    OutlinedButton(
                        onClick = {
                            val intent = Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.fromParts("package", context.packageName, null),
                            )
                            context.startActivity(intent)
                        },
                    ) {
                        Text("Definições (2.º plano)")
                    }
                }
            }
        }

        HorizontalDivider()

        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(
                text = "3. Serviço de Protecção Activa",
                fontWeight = FontWeight.SemiBold,
            )
            Text(
                text = "Estado: ${if (trackingActive) "Activo (notificação visível)" else "Parado"} · Fila offline: $pendingQueueCount",
                style = MaterialTheme.typography.bodySmall,
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        LocationTrackingService.start(context)
                        refreshLocalState()
                        statusMessage = "Serviço de localização autorizado iniciado."
                    },
                    enabled = deviceCode != null && trackingConsent && fgGranted,
                ) {
                    Text("Iniciar protecção")
                }

                OutlinedButton(
                    onClick = {
                        LocationTrackingService.stop(context)
                        refreshLocalState()
                        statusMessage = "Serviço de localização parado."
                    },
                    enabled = trackingActive,
                ) {
                    Text("Parar")
                }

                OutlinedButton(
                    onClick = {
                        LocationSyncWorker.enqueueOneShot(context)
                        refreshLocalState()
                    },
                ) {
                    Text("Sincronizar")
                }
            }
        }
    }
}
