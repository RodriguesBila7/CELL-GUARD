package mz.mobiguard.app.core.network

import kotlinx.serialization.Serializable

@Serializable
data class LoginRequest(
    val phoneNumber: String,
    val password: String,
)

@Serializable
data class RegisterRequest(
    val fullName: String,
    val phoneNumber: String,
    val password: String,
    val email: String? = null,
)

@Serializable
data class VerifyPhoneRequest(
    val phoneNumber: String,
    val code: String,
)

@Serializable
data class AuthUserDto(
    val id: String,
    val fullName: String,
    val phoneNumber: String,
    val role: String,
    val status: String,
)

@Serializable
data class AuthTokensDto(
    val accessToken: String,
    val refreshToken: String,
    val tokenType: String,
    val expiresInSeconds: Int,
)

@Serializable
data class AuthSessionResponse(
    val user: AuthUserDto,
    val tokens: AuthTokensDto,
)

@Serializable
data class RegisterResponse(
    val user: AuthUserDto,
    val requiresPhoneVerification: Boolean,
    val otpExpiresInSeconds: Int,
)

@Serializable
data class RegisterDeviceRequest(
    val brand: String,
    val model: String,
    val platform: String = "ANDROID",
    val osVersion: String,
    val appVersion: String,
    val trackingConsent: Boolean,
    val publicKeyPem: String,
    val keyAlgorithm: String = "ECDSA_P256",
)

@Serializable
data class DeviceKeyDto(
    val id: String,
    val keyVersion: Int,
    val algorithm: String,
    val status: String,
)

@Serializable
data class DeviceResponse(
    val id: String,
    val deviceCode: String,
    val businessStatus: String,
    val connectivityStatus: String,
    val trackingConsent: Boolean,
    val activeKey: DeviceKeyDto? = null,
)

@Serializable
data class ChallengeResponse(
    val deviceId: String,
    val deviceCode: String,
    val nonce: String,
    val expiresAt: String,
)

@Serializable
data class VerifyDeviceChallengeRequest(
    val keyVersion: Int,
    val nonce: String,
    val timestamp: String,
    val signature: String,
)

@Serializable
data class DeviceVerificationResponse(
    val verified: Boolean,
    val deviceId: String,
    val deviceCode: String,
    val keyVersion: Int,
    val businessStatus: String,
    val connectivityStatus: String,
    val deviceAccessToken: String,
    val expiresInSeconds: Int,
)

@Serializable
data class SubmitLocationRequest(
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Float,
    val altitudeMeters: Double? = null,
    val speedMps: Float? = null,
    val headingDegrees: Float? = null,
    val batteryLevel: Int? = null,
    val connectionType: String,
    val provider: String = "fused",
    val recordedAt: String,
    val clientEventId: String,
    val foregroundPermissionGranted: Boolean,
    val backgroundPermissionGranted: Boolean,
)

@Serializable
data class UpdateLocationStatusRequest(
    val foregroundPermissionGranted: Boolean,
    val backgroundPermissionGranted: Boolean,
    val gpsEnabled: Boolean,
    val connectionType: String,
    val recordedAt: String,
)

@Serializable
data class ApiErrorResponse(
    val message: String? = null,
)

@Serializable
data class RemoteCommandPayloadDto(
    val lockMessage: String? = null,
    val contactPhone: String? = null,
    val alarmDurationSeconds: Int? = null,
    val recordDurationSeconds: Int? = null,
    val sessionId: String? = null,
    val lens: String? = null,
)

@Serializable
data class RemoteCommandDto(
    val id: String,
    val deviceId: String,
    val commandType: String,
    val status: String,
    val payload: RemoteCommandPayloadDto? = null,
    val createdAt: String,
)

@Serializable
data class MonitoringSessionDto(
    val id: String,
    val deviceId: String,
    val sessionType: String,
    val status: String,
    val activeIndicator: String,
    val expiresAt: String,
)

@Serializable
data class AgentWorkResponse(
    val deviceId: String,
    val serverTime: String,
    val pendingCommands: List<RemoteCommandDto>,
    val authorizedSessions: List<MonitoringSessionDto>,
)

@Serializable
data class AckCommandRequest(
    val status: String,
    val failureReason: String? = null,
)

@Serializable
data class UploadVisualCaptureRequest(
    val sessionId: String? = null,
    val lens: String,
    val mimeType: String,
    val dataUrl: String,
    val indicatorDisplayed: Boolean = true,
    val capturedAt: String,
    val notes: String? = null,
)

@Serializable
data class UploadAudioCaptureRequest(
    val sessionId: String? = null,
    val mimeType: String,
    val durationSeconds: Int,
    val dataUrl: String,
    val indicatorDisplayed: Boolean = true,
    val capturedAt: String,
    val notes: String? = null,
)

@Serializable
data class ReportSimTelemetryRequest(
    val simSlotIndex: Int = 0,
    val carrierName: String,
    val countryIso: String? = null,
    val iccid: String? = null,
    val simPresent: Boolean,
)
