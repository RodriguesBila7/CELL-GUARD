package mz.mobiguard.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import mz.mobiguard.app.MobiGuardApplication

private enum class AuthTab { LOGIN, REGISTER, VERIFY }

@Composable
fun AuthScreen(
    app: MobiGuardApplication,
    onAuthenticated: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    var tab by remember { mutableStateOf(AuthTab.LOGIN) }
    var apiUrl by remember { mutableStateOf(app.sessionStore.apiBaseUrl) }
    var fullName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(
            text = "MobiGuard",
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Bold,
        )
        Text(
            text = "Protecção de dispositivos móveis",
            style = MaterialTheme.typography.bodyMedium,
        )

        OutlinedTextField(
            value = apiUrl,
            onValueChange = {
                apiUrl = it
                app.sessionStore.apiBaseUrl = it
            },
            label = { Text("URL da API") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        if (message != null) {
            Text(
                text = message!!,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall,
            )
        }

        if (tab == AuthTab.REGISTER) {
            OutlinedTextField(
                value = fullName,
                onValueChange = { fullName = it },
                label = { Text("Nome completo") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        OutlinedTextField(
            value = phone,
            onValueChange = { phone = it },
            label = { Text("Telefone (ex.: +258841234567)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        if (tab == AuthTab.REGISTER) {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("E-mail (opcional)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        if (tab == AuthTab.VERIFY) {
            OutlinedTextField(
                value = otpCode,
                onValueChange = { otpCode = it },
                label = { Text("Código OTP (6 dígitos)") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        } else {
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Palavra-passe") },
                visualTransformation = PasswordVisualTransformation(),
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }

        Button(
            onClick = {
                scope.launch {
                    busy = true
                    message = null
                    try {
                        app.sessionStore.apiBaseUrl = apiUrl
                        when (tab) {
                            AuthTab.LOGIN -> {
                                val session = app.apiClient.login(phone, password)
                                app.sessionStore.userAccessToken = session.tokens.accessToken
                                app.sessionStore.userRefreshToken = session.tokens.refreshToken
                                app.sessionStore.userPhone = session.user.phoneNumber
                                onAuthenticated()
                            }
                            AuthTab.REGISTER -> {
                                val reg = app.apiClient.register(fullName, phone, password, email)
                                phone = reg.user.phoneNumber
                                message = "Conta criada. Insira o código OTP."
                                tab = AuthTab.VERIFY
                            }
                            AuthTab.VERIFY -> {
                                val session = app.apiClient.verifyPhone(phone, otpCode)
                                app.sessionStore.userAccessToken = session.tokens.accessToken
                                app.sessionStore.userRefreshToken = session.tokens.refreshToken
                                app.sessionStore.userPhone = session.user.phoneNumber
                                onAuthenticated()
                            }
                        }
                    } catch (ex: Exception) {
                        message = ex.message ?: "Erro de autenticação"
                    } finally {
                        busy = false
                    }
                }
            },
            enabled = !busy,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(
                when (tab) {
                    AuthTab.LOGIN -> if (busy) "A entrar..." else "Entrar"
                    AuthTab.REGISTER -> if (busy) "A criar..." else "Criar conta"
                    AuthTab.VERIFY -> if (busy) "A validar..." else "Verificar telefone"
                },
            )
        }

        Spacer(modifier = Modifier.height(4.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (tab != AuthTab.LOGIN) {
                OutlinedButton(onClick = { tab = AuthTab.LOGIN }) {
                    Text("Login")
                }
            }
            if (tab != AuthTab.REGISTER) {
                OutlinedButton(onClick = { tab = AuthTab.REGISTER }) {
                    Text("Criar conta")
                }
            }
        }
    }
}
