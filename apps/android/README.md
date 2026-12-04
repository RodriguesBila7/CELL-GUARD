# MobiGuard Android (`apps/android`)

Aplicação Android nativa em **Kotlin + Jetpack Compose** (`mz.mobiguard.app`, Minimum SDK API 26, Compile/Target SDK 35).

## Estrutura Implementada

- `core/security/DeviceKeyStoreManager.kt`: geração de par de chaves **ECDSA P-256 (`secp256r1`)** protegido pelo `AndroidKeyStore`, exportação SPKI PEM e assinatura `SHA256withECDSA` dos desafios criptográficos da API.
- `core/security/SecureSessionStore.kt`: armazenamento cifrado (`EncryptedSharedPreferences`) para tokens, `deviceId`, `deviceCode` e `deviceAccessToken`.
- `core/database/`: fila local com **Room Database** (`pending_locations`) usando `clientEventId` para envio idempotente após falhas de rede.
- `core/network/`: cliente REST OkHttp + Kotlin Serialization integrado com `/api/v1/auth/*`, `/api/v1/devices`, `/api/v1/device-identity/:id/challenges`, `/api/v1/devices/:id/verify`, `/api/v1/locations` e endpoints de execução no dispositivo (`/api/v1/monitoring/agent/*`).
- `location/LocationTrackingService.kt`: **Foreground Service** transparente com notificação visível, recolha por `FusedLocationProviderClient` e envio de estado quando GPS/permissões estiverem desactivados.
- `tracking/LocationSyncWorker.kt` & `BootCompletedReceiver.kt`: sincronização em fila via `WorkManager` e retoma após reinício quando autorizado pelo proprietário.
- `ui/`: ecrãs Jetpack Compose para login/registo por telefone, OTP, consentimento transparente, permissões e controlo do serviço.

## Como compilar e executar no Android Studio

1. Abra o **Android Studio** e seleccione **Open** apontando para `apps/android`.
2. Aguarde o **Gradle Sync** descarregar as dependências e gerar o wrapper se necessário.
3. Com o backend local a correr (`pnpm dev:api`), o emulador Android comunica com `http://10.0.2.2:3000/api/v1` por omissão (para telemóvel físico na mesma rede Wi-Fi, ajuste o campo *URL da API* ou use HTTPS).
4. Execute a configuração `app` num emulador ou dispositivo físico Android com depuração USB.
