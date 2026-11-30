# MobiGuard — Enterprise Device Protection

Plataforma SaaS de segurança, localização autorizada, gestão e recuperação de dispositivos móveis (monorepositório modular).

## Estrutura do Monorepositório

```text
.
├── apps/
│   ├── api/            # Backend NestJS + TypeScript (Monólito Modular + Socket.IO /ws)
│   ├── web/            # Painel Web React + Vite + TypeScript + Leaflet
│   └── android/        # Aplicação Android Kotlin + Jetpack Compose (mz.mobiguard.app)
├── packages/
│   ├── shared-types/   # Tipos e enums partilhados entre API e Web
│   └── api-contracts/  # Contratos/DTOs partilhados da API v1
├── infrastructure/     # Docker Compose (PostgreSQL 17 + Redis 7)
├── docs/               # Especificação técnica (SRS) e guias de configuração
├── scripts/            # Scripts operacionais e de automação
├── AGENTS.md           # Regras persistentes de engenharia para o projecto
├── package.json
└── pnpm-workspace.yaml
```

## Módulos Implementados

- **Backend (`apps/api`):**
  - `health`: readiness PostgreSQL/Redis (`GET /api/v1/health`, `/health/live`) + Swagger `/api/docs`.
  - `auth` & `users`: registo por telefone (e-mail opcional), OTP, login, refresh rotativo com detecção de reutilização, reset de palavra-passe e RBAC.
  - `devices` & `device-identity`: gestão de dispositivos, separação de estado de negócio vs conectividade, IMEI/Serial opcionais protegidos por AES-256-GCM + HMAC-SHA256, chaves ECDSA P-256 / RSA-2048 e autenticação por desafio criptográfico.
  - `locations`: telemetria autenticada (`deviceAccessToken`), fila idempotente (`clientEventId`), estado GPS/permissões sem inventar coordenadas, histórico e WebSockets autenticados (`/ws`).
  - `recovery`: declarações de roubo (`STOLEN`), processos de recuperação, fecho e relatório cronológico.
  - `subscriptions` & `payments`: planos comerciais em MT (`FREE`, `PREMIUM`, `FAMILY`, `BUSINESS`, `ENTERPRISE`), checkout agnóstico de fornecedor (M-Pesa, e-Mola, mKesh, bancos) e activação exclusivamente por webhook HMAC-SHA256.
  - `audit`: registo e consulta administrativa de eventos de segurança.
- **Painel Web (`apps/web`):** Consola enterprise minimalista com login/registo/OTP, dashboard real, gestão de dispositivos, mapa Leaflet em tempo real (`/ws`), Recovery Center, subscrições/pagamentos e administração/auditoria.
- **Android (`apps/android`):** Projecto nativo Kotlin + Jetpack Compose com `AndroidKeyStore` ECDSA P-256, `EncryptedSharedPreferences`, fila offline Room + WorkManager, `FusedLocationProviderClient` e Foreground Service transparente.

## Comandos Principais

```powershell
# 1. Instalar dependências do workspace
pnpm install

# 2. Subir PostgreSQL 17 e Redis 7 via Docker Compose
pnpm db:up
pnpm db:ps

# 3. Executar migrações da base de dados
pnpm --dir apps/api migration:run

# 4. Iniciar backend e painel web em simultâneo (ou separadamente)
pnpm dev
# Ou em terminais separados:
pnpm dev:api
pnpm dev:web

# 5. Compilar e testar
pnpm -r build
pnpm --dir apps/api typecheck
pnpm --dir apps/api lint
pnpm --dir apps/api test --runInBand
pnpm --dir apps/api test:e2e --runInBand
```

## Documentação

- [Especificação Técnica (SRS)](./docs/SRS.md)
- [Guia de Configuração e Execução](./docs/SETUP.md)
- [Guia Android](./apps/android/README.md)
