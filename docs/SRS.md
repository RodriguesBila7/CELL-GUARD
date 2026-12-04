# MobiGuard — Documento de Especificação Técnica (SRS)

**Versão:** 1.0  
**Tipo de produto:** SaaS — Enterprise Mobile Device Protection & Recovery  
**Mercado inicial:** Moçambique  
**Stack principal:** NestJS + PostgreSQL + Redis · React + Vite + TypeScript · Android (Kotlin + Jetpack Compose)

---

## 1. Visão Geral e Limites do Sistema

O MobiGuard permite aos utilizadores e organizações registar dispositivos, gerir identidades criptográficas de equipamentos, acompanhar localizações autorizadas, registar incidentes de roubo e gerir subscrições.

### Níveis de Persistência
- **Nível A — Consumer (Aplicação Convencional):** Compatível com dispositivos Android em geral; localização autorizada e retoma após reinício. Não sobrevive a reposição de fábrica após remoção da aplicação.
- **Nível B — Enterprise (Gestão Empresarial):** Integração futura com Android Enterprise / Android Management API / Zero-touch Enrollment para equipamentos elegíveis previamente inscritos.
- **Nível C — Parcerias (Fabricantes e Operadoras):** Integrações legais e autorizadas para mecanismos adicionais de bloqueio e recuperação.

### Regras de Segurança e Conformidade
- Sem monitorização clandestina ou oculta.
- Sem contorno de permissões do Android.
- Sem promessa de rastreamento universal por IMEI após formatação.
- Consentimento informado, RBAC no servidor e logs de auditoria para operações sensíveis.

---

## 2. Arquitectura Lógica (Monólito Modular)

Módulos iniciais do backend (`apps/api/src/modules/`):
1. `auth` — Registo e autenticação por telefone (email opcional), JWT e refresh tokens.
2. `users` — Perfis, contas e permissões RBAC.
3. `devices` — Registo multi-plataforma (`ANDROID` / `IOS`), catálogo 4G/5G de marcas/modelos (`@mobiguard/shared-types`), estados de negócio e conectividade.
4. `device-identity` — Identificadores originais validados (IMEI de 15 dígitos GSMA Luhn e Número de Série de fábrica por fabricante, cifrados com AES-256-GCM e blind index HMAC) e chaves criptográficas de dispositivo.
5. `locations` — CRUD completo de localizações (`/api/v1/devices/:id/locations`), recepção autenticada por dispositivo (`POST /api/v1/locations`), stream em tempo real SSE (`GET /api/v1/devices/:id/locations/stream`) apoiado por cache Redis para ambientes serverless em conjunto com WebSocket (`/ws`), transmissão contínua GNSS na consola Web, check-in GPS multi-amostra (`POST /api/v1/devices/:id/locations/check-in`), calibração manual de pino (`PATCH`) e eliminação auditada (`DELETE`), além de integração Web para Google Maps, Apple Maps, Google Find Hub e iCloud Buscar sem rastreio clandestino.
6. `recovery` — Participações de roubo e processos de recuperação.
7. `subscriptions` — Planos comerciais, limites e estado de subscrição.
8. `audit` — Registo imutável de auditoria administrativa e de segurança.
9. `monitoring` — Monitorização avançada e análise de segurança (`/api/v1/devices/:id/monitoring/*` e `/api/v1/monitoring/agent/*`): sessões autorizadas de câmara frontal/traseira e gravação áudio com indicador visível obrigatório, comandos remotos auditados (`REMOTE_LOCK`, `AUDIBLE_ALARM`, `LOCK_SCREEN_MESSAGE`, `DATA_PROTECTION`, `REMOTE_WIPE` com confirmação pelo código do dispositivo), deteção automática de alteração no cartão SIM (baseline SHA-256 + ICCID mascarado), alertas de perda de conexão e dossiê de incidente exportável. Nota técnica: o IMEI isoladamente não ativa câmara, áudio nem comandos remotos — todas as acções dependem de agente instalado, permissões do sistema e autorização do proprietário.

*(Módulos complementares previstos para fases seguintes: `notifications`, `payments`, `organizations`, `integrations`.)*

---

## 3. Estados Padronizados de Equipamentos

- **Conectividade:** `ONLINE`, `OFFLINE`
- **Estado de negócio:** `PENDING`, `ACTIVE`, `PROTECTION_ENABLED`, `STOLEN`, `RECOVERY_IN_PROGRESS`, `RECOVERED`, `SUSPENDED`, `UNLINKED`

---

## 4. Convenções da API

- Prefixo global: `/api/v1`
- Formato: JSON sobre HTTPS
- Autenticação: Bearer Access Token + Refresh Token rotativo
- Documentação: OpenAPI/Swagger (`/api/docs`)
