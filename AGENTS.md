# MobiGuard — Engineering Rules

Act as a Senior Software Architect and Full-Stack Engineer responsible for developing **MobiGuard**, a commercial enterprise mobile device protection platform.

## Architecture
- Use a modular monorepo (`apps/api`, `apps/web`, `apps/android`, `packages/*`, `infrastructure/`, `docs/`).
- Backend: NestJS + TypeScript (Modular Monolith).
- Web: React + Vite + TypeScript.
- Android: Kotlin + Jetpack Compose.
- Database: PostgreSQL (via TypeORM with explicit migrations).
- Cache & Queues: Redis.
- API: REST with versioning (`/api/v1`) and OpenAPI/Swagger documentation.

## Engineering Standards
- Inspect existing files before modifying them.
- Never overwrite working code without understanding its purpose.
- Keep modules independent and maintainable.
- Separate controllers, services, repositories, entities, and DTOs.
- Use strict TypeScript.
- Validate all API inputs globally and at DTO boundaries.
- Implement server-side authorization (RBAC and resource ownership checks).
- Never hardcode secrets or production credentials.
- Write tests for critical functionality.
- Update documentation whenever architecture changes.

## Product Requirements
- Phone-based account registration (email optional).
- Device registration and cryptographic identity (`device_id`, `device_keys`).
- Transparent, consent-based GPS tracking.
- Authenticated location reporting.
- Device management and status separation (business state vs connectivity state).
- Recovery incident management.
- Provider-agnostic subscription and payment management.
- Future Enterprise Android enrollment integration (Android Enterprise / Zero-touch).

## Security & Compliance
- Never implement covert tracking.
- Never bypass Android permissions.
- Never assume unrestricted IMEI access on modern Android.
- Never promise tracking after factory reset on conventional devices.
- Protect location data and device identifiers at rest and in transit.
- Maintain audit logs for sensitive operations.

## UI/UX
- Enterprise minimalist design (navy, blue, green/status, clean neutral surfaces).
- Consistent navigation and functional tables/maps.
- Avoid unnecessary cards, decorative animations, and redundant text.
- Responsive layouts.
- Display real backend data, never invented statistics.

## Development Workflow
- Implement one module/phase at a time.
- Explain architectural decisions concisely.
- Run builds and tests after changes and fix errors before continuing.
- Never claim a feature or service check is complete without direct verification.
- Do not create unnecessary files or duplicate functionality.
