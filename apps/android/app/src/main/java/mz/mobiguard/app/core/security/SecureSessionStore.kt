package mz.mobiguard.app.core.security

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import mz.mobiguard.app.BuildConfig

class SecureSessionStore(context: Context) {

    private val prefs: SharedPreferences

    init {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        prefs = EncryptedSharedPreferences.create(
            context,
            "mobiguard_secure_session",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )
    }

    var apiBaseUrl: String
        get() = prefs.getString(KEY_API_BASE_URL, BuildConfig.DEFAULT_API_BASE_URL)
            ?: BuildConfig.DEFAULT_API_BASE_URL
        set(value) = prefs.edit().putString(KEY_API_BASE_URL, value.trimEnd('/')).apply()

    var userAccessToken: String?
        get() = prefs.getString(KEY_USER_ACCESS_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_USER_ACCESS_TOKEN, value).apply()

    var userRefreshToken: String?
        get() = prefs.getString(KEY_USER_REFRESH_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_USER_REFRESH_TOKEN, value).apply()

    var userPhone: String?
        get() = prefs.getString(KEY_USER_PHONE, null)
        set(value) = prefs.edit().putString(KEY_USER_PHONE, value).apply()

    var deviceId: String?
        get() = prefs.getString(KEY_DEVICE_ID, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_ID, value).apply()

    var deviceCode: String?
        get() = prefs.getString(KEY_DEVICE_CODE, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_CODE, value).apply()

    var keyVersion: Int
        get() = prefs.getInt(KEY_VERSION, 1)
        set(value) = prefs.edit().putInt(KEY_VERSION, value).apply()

    var deviceAccessToken: String?
        get() = prefs.getString(KEY_DEVICE_ACCESS_TOKEN, null)
        set(value) = prefs.edit().putString(KEY_DEVICE_ACCESS_TOKEN, value).apply()

    var trackingConsentGranted: Boolean
        get() = prefs.getBoolean(KEY_TRACKING_CONSENT, false)
        set(value) = prefs.edit().putBoolean(KEY_TRACKING_CONSENT, value).apply()

    var trackingActive: Boolean
        get() = prefs.getBoolean(KEY_TRACKING_ACTIVE, false)
        set(value) = prefs.edit().putBoolean(KEY_TRACKING_ACTIVE, value).apply()

    fun clearSession() {
        prefs.edit()
            .remove(KEY_USER_ACCESS_TOKEN)
            .remove(KEY_USER_REFRESH_TOKEN)
            .remove(KEY_USER_PHONE)
            .remove(KEY_DEVICE_ID)
            .remove(KEY_DEVICE_CODE)
            .remove(KEY_VERSION)
            .remove(KEY_DEVICE_ACCESS_TOKEN)
            .remove(KEY_TRACKING_CONSENT)
            .remove(KEY_TRACKING_ACTIVE)
            .apply()
    }

    companion object {
        private const val KEY_API_BASE_URL = "api_base_url"
        private const val KEY_USER_ACCESS_TOKEN = "user_access_token"
        private const val KEY_USER_REFRESH_TOKEN = "user_refresh_token"
        private const val KEY_USER_PHONE = "user_phone"
        private const val KEY_DEVICE_ID = "device_id"
        private const val KEY_DEVICE_CODE = "device_code"
        private const val KEY_VERSION = "key_version"
        private const val KEY_DEVICE_ACCESS_TOKEN = "device_access_token"
        private const val KEY_TRACKING_CONSENT = "tracking_consent"
        private const val KEY_TRACKING_ACTIVE = "tracking_active"
    }
}
