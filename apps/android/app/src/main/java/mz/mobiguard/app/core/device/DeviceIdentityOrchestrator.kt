package mz.mobiguard.app.core.device

import android.os.Build
import mz.mobiguard.app.BuildConfig
import mz.mobiguard.app.core.network.MobiGuardApiClient
import mz.mobiguard.app.core.network.RegisterDeviceRequest
import mz.mobiguard.app.core.network.VerifyDeviceChallengeRequest
import mz.mobiguard.app.core.security.DeviceKeyStoreManager
import mz.mobiguard.app.core.security.SecureSessionStore
import java.time.Instant

class DeviceIdentityOrchestrator(
    private val sessionStore: SecureSessionStore,
    private val keyStoreManager: DeviceKeyStoreManager,
    private val apiClient: MobiGuardApiClient,
) {
    suspend fun registerCurrentDevice(trackingConsent: Boolean): String {
        val userToken = sessionStore.userAccessToken
            ?: throw IllegalStateException("Sessão de utilizador não autenticada")
        val publicKeyPem = keyStoreManager.ensureKeyPairAndExportPem()

        val created = apiClient.registerDevice(
            userToken,
            RegisterDeviceRequest(
                brand = Build.MANUFACTURER.replaceFirstChar { it.uppercase() },
                model = Build.MODEL,
                osVersion = "Android ${Build.VERSION.RELEASE}",
                appVersion = BuildConfig.VERSION_NAME,
                trackingConsent = trackingConsent,
                publicKeyPem = publicKeyPem,
            ),
        )

        sessionStore.deviceId = created.id
        sessionStore.deviceCode = created.deviceCode
        sessionStore.keyVersion = created.activeKey?.keyVersion ?: 1
        sessionStore.trackingConsentGranted = created.trackingConsent

        authenticateDeviceWithChallenge()
        return created.deviceCode
    }

    suspend fun authenticateDeviceWithChallenge(): String {
        val deviceId = sessionStore.deviceId
            ?: throw IllegalStateException("Dispositivo ainda não registado")
        val deviceCode = sessionStore.deviceCode
            ?: throw IllegalStateException("Device ID ausente")
        val keyVersion = sessionStore.keyVersion

        val challenge = apiClient.createDeviceChallenge(deviceId)
        val timestampIso = Instant.now().toString()
        val signature = keyStoreManager.signCanonicalChallenge(
            deviceCode = deviceCode,
            keyVersion = keyVersion,
            nonce = challenge.nonce,
            timestampIso = timestampIso,
        )

        val verified = apiClient.verifyDeviceChallenge(
            deviceId,
            VerifyDeviceChallengeRequest(
                keyVersion = keyVersion,
                nonce = challenge.nonce,
                timestamp = timestampIso,
                signature = signature,
            ),
        )

        sessionStore.deviceAccessToken = verified.deviceAccessToken
        return verified.deviceAccessToken
    }
}
