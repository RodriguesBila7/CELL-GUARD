package mz.mobiguard.app.core.network

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import mz.mobiguard.app.core.security.SecureSessionStore
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.TimeUnit

class ApiException(val statusCode: Int, message: String) : Exception(message)

class MobiGuardApiClient(
    private val sessionStore: SecureSessionStore,
) {
    private val json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .writeTimeout(20, TimeUnit.SECONDS)
        .build()

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    suspend fun login(phoneNumber: String, password: String): AuthSessionResponse {
        val body = json.encodeToString(LoginRequest.serializer(), LoginRequest(phoneNumber, password))
        return executePost("/auth/login", body, null, AuthSessionResponse.serializer())
    }

    suspend fun register(
        fullName: String,
        phoneNumber: String,
        password: String,
        email: String?,
    ): RegisterResponse {
        val body = json.encodeToString(
            RegisterRequest.serializer(),
            RegisterRequest(fullName, phoneNumber, password, email?.takeIf { it.isNotBlank() }),
        )
        return executePost("/auth/register", body, null, RegisterResponse.serializer())
    }

    suspend fun verifyPhone(phoneNumber: String, code: String): AuthSessionResponse {
        val body = json.encodeToString(
            VerifyPhoneRequest.serializer(),
            VerifyPhoneRequest(phoneNumber, code),
        )
        return executePost("/auth/verify-phone", body, null, AuthSessionResponse.serializer())
    }

    suspend fun registerDevice(
        userAccessToken: String,
        request: RegisterDeviceRequest,
    ): DeviceResponse {
        val body = json.encodeToString(RegisterDeviceRequest.serializer(), request)
        return executePost("/devices", body, userAccessToken, DeviceResponse.serializer())
    }

    suspend fun createDeviceChallenge(deviceId: String): ChallengeResponse {
        return executePost(
            "/device-identity/$deviceId/challenges",
            "{}",
            null,
            ChallengeResponse.serializer(),
        )
    }

    suspend fun verifyDeviceChallenge(
        deviceId: String,
        request: VerifyDeviceChallengeRequest,
    ): DeviceVerificationResponse {
        val body = json.encodeToString(VerifyDeviceChallengeRequest.serializer(), request)
        return executePost(
            "/devices/$deviceId/verify",
            body,
            null,
            DeviceVerificationResponse.serializer(),
        )
    }

    suspend fun submitLocation(
        deviceAccessToken: String,
        request: SubmitLocationRequest,
    ) {
        val body = json.encodeToString(SubmitLocationRequest.serializer(), request)
        executePostUnit("/locations", body, deviceAccessToken)
    }

    suspend fun updateLocationStatus(
        deviceAccessToken: String,
        request: UpdateLocationStatusRequest,
    ) {
        val body = json.encodeToString(UpdateLocationStatusRequest.serializer(), request)
        executePostUnit("/locations/status", body, deviceAccessToken)
    }

    suspend fun pollAgentWork(deviceAccessToken: String): AgentWorkResponse {
        return executeGet("/monitoring/agent/commands", deviceAccessToken, AgentWorkResponse.serializer())
    }

    suspend fun ackAgentCommand(
        deviceAccessToken: String,
        commandId: String,
        request: AckCommandRequest,
    ) {
        val body = json.encodeToString(AckCommandRequest.serializer(), request)
        executePostUnit("/monitoring/agent/commands/$commandId/ack", body, deviceAccessToken)
    }

    suspend fun uploadVisualCapture(
        deviceAccessToken: String,
        request: UploadVisualCaptureRequest,
    ) {
        val body = json.encodeToString(UploadVisualCaptureRequest.serializer(), request)
        executePostUnit("/monitoring/agent/captures", body, deviceAccessToken)
    }

    suspend fun uploadAudioCapture(
        deviceAccessToken: String,
        request: UploadAudioCaptureRequest,
    ) {
        val body = json.encodeToString(UploadAudioCaptureRequest.serializer(), request)
        executePostUnit("/monitoring/agent/audio", body, deviceAccessToken)
    }

    suspend fun reportSimTelemetry(
        deviceAccessToken: String,
        request: ReportSimTelemetryRequest,
    ) {
        val body = json.encodeToString(ReportSimTelemetryRequest.serializer(), request)
        executePostUnit("/monitoring/agent/sim-telemetry", body, deviceAccessToken)
    }

    private suspend fun <T> executeGet(
        path: String,
        bearerToken: String?,
        deserializer: KSerializer<T>,
    ): T = withContext(Dispatchers.IO) {
        val raw = performGet(path, bearerToken)
        json.decodeFromString(deserializer, raw)
    }

    private fun performGet(
        path: String,
        bearerToken: String?,
    ): String {
        val url = "${sessionStore.apiBaseUrl}$path"
        val builder = Request.Builder().url(url).get()
        if (!bearerToken.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $bearerToken")
        }

        client.newCall(builder.build()).execute().use { response ->
            val responseBody = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw ApiException(response.code, "HTTP ${response.code}: $responseBody")
            }
            if (responseBody.isBlank()) {
                throw IOException("Empty response body from $path")
            }
            return responseBody
        }
    }

    private suspend fun <T> executePost(
        path: String,
        jsonBody: String,
        bearerToken: String?,
        deserializer: KSerializer<T>,
    ): T = withContext(Dispatchers.IO) {
        val raw = performPost(path, jsonBody, bearerToken)
        json.decodeFromString(deserializer, raw)
    }

    private suspend fun executePostUnit(
        path: String,
        jsonBody: String,
        bearerToken: String?,
    ) = withContext(Dispatchers.IO) {
        performPost(path, jsonBody, bearerToken)
    }

    private fun performPost(
        path: String,
        jsonBody: String,
        bearerToken: String?,
    ): String {
        val url = "${sessionStore.apiBaseUrl}$path"
        val builder = Request.Builder()
            .url(url)
            .post(jsonBody.toRequestBody(jsonMediaType))
        if (!bearerToken.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $bearerToken")
        }

        client.newCall(builder.build()).execute().use { response ->
            val responseBody = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                val parsedMessage = try {
                    json.decodeFromString(ApiErrorResponse.serializer(), responseBody).message
                } catch (_: Exception) {
                    null
                }
                throw ApiException(
                    response.code,
                    parsedMessage ?: "HTTP ${response.code}: $responseBody",
                )
            }
            if (responseBody.isBlank()) {
                throw IOException("Empty response body from $path")
            }
            return responseBody
        }
    }
}
