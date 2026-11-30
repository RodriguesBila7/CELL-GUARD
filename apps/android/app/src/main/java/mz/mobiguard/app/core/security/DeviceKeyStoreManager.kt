package mz.mobiguard.app.core.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.spec.ECGenParameterSpec

class DeviceKeyStoreManager {

    companion object {
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "mobiguard_device_identity_ecdsa_p256"
    }

    fun ensureKeyPairAndExportPem(): String {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        if (!keyStore.containsAlias(KEY_ALIAS)) {
            val generator = KeyPairGenerator.getInstance(
                KeyProperties.KEY_ALGORITHM_EC,
                ANDROID_KEYSTORE,
            )
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_SIGN or KeyProperties.PURPOSE_VERIFY,
            )
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .build()
            generator.initialize(spec)
            generator.generateKeyPair()
        }

        val cert = keyStore.getCertificate(KEY_ALIAS)
            ?: throw IllegalStateException("Keystore certificate missing for alias $KEY_ALIAS")
        val spkiDer = cert.publicKey.encoded
        val base64 = Base64.encodeToString(spkiDer, Base64.NO_WRAP)
        val chunked = base64.chunked(64).joinToString("\n")
        return "-----BEGIN PUBLIC KEY-----\n$chunked\n-----END PUBLIC KEY-----"
    }

    fun signCanonicalChallenge(
        deviceCode: String,
        keyVersion: Int,
        nonce: String,
        timestampIso: String,
    ): String {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        val entry = keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.PrivateKeyEntry
            ?: throw IllegalStateException("Private key missing from AndroidKeyStore")
        val privateKey: PrivateKey = entry.privateKey

        val canonicalPayload = "mobiguard:v1:$deviceCode:$keyVersion:$nonce:$timestampIso"
        val signature = Signature.getInstance("SHA256withECDSA").apply {
            initSign(privateKey)
            update(canonicalPayload.toByteArray(Charsets.UTF_8))
        }.sign()

        return Base64.encodeToString(signature, Base64.NO_WRAP)
    }
}
