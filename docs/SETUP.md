# MobiGuard — Guia de Configuração e Execução

## 1. Preparação no Windows

1. **Node.js (22+ LTS):** confirmar com `node -v`.
2. **pnpm:** confirmar com `pnpm -v`.
3. **Docker Desktop:** instalar e iniciar o Docker Desktop para disponibilizar PostgreSQL 17 e Redis 7.
4. **Android Studio + SDK:** confirmar em *Settings → Languages & Frameworks → Android SDK* (Android SDK, Platform-Tools e Emulator).

## 2. Variáveis de Ambiente

Na raiz do projecto:
```powershell
Copy-Item .env.example .env
```

Na pasta `infrastructure/`:
```powershell
Copy-Item infrastructure\.env.example infrastructure\.env
```

> Nunca utilize palavras-passe de desenvolvimento em produção nem publique ficheiros `.env` no Git.

## 3. Subir Base de Dados e Cache (Docker)

```powershell
pnpm db:up
pnpm db:ps
```

Confirme que `mobiguard-db` (PostgreSQL 17) e `mobiguard-redis` (Redis 7) estão com estado `healthy` / `running`.

## 4. Migrações e Execução da API

```powershell
# Instalar dependências
pnpm install

# Executar migrações TypeORM
pnpm --dir apps/api migration:run

# Modo desenvolvimento
pnpm dev:api

# Compilação de produção
pnpm build:api

# Testes unitários e end-to-end
pnpm test:api
pnpm test:api:e2e
```

## 5. Execução Unificada (API + Painel Web) e Painel Web (Vite + React)

```powershell
# Arrancar API e Painel Web em simultâneo num único terminal
pnpm dev

# Ou apenas o Painel Web em modo desenvolvimento / produção
pnpm dev:web
pnpm build:web
```

## 6. Publicação na Nuvem (Vercel Services ou Render)

### Opção A — Tudo na Vercel (Vercel Services [Beta] + Neon + Upstash)

1. [vercel.json](../vercel.json) publica `frontend` (`apps/web`) e `backend` (`apps/api`, NestJS) no mesmo projeto Vercel (`/api/*` e `/socket.io/*` → `backend`, `/*` → `frontend`).
2. Crie no Vercel Marketplace **Neon** (Postgres) e **Upstash for Redis**, ligando-os ao projeto (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `REDIS_URL`).
3. Execute as migrações contra o Neon Postgres:
   ```powershell
   pnpm dlx vercel env pull .env.local --environment=production --yes
   pnpm --dir apps/api migration:run:prod
   ```
4. Defina na Vercel `API_PREFIX=api/v1`, `VITE_API_URL=/api/v1`, `CORS_ORIGIN=https://<teu-dominio>.vercel.app`, `DB_SSL=true`, as 4 chaves secretas (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `DEVICE_IDENTIFIER_ENCRYPTION_KEY`, `PAYMENT_WEBHOOK_SECRET`) e `OTP_DELIVERY_MODE=log` apenas durante testes iniciais antes da integração de gateway SMS.

### Opção B — Backend separado no Render

Importe [render.yaml](../render.yaml) como **Blueprint** no Render e defina `VITE_API_URL` / `VITE_WS_URL` na Vercel apontando para o URL do Render.
