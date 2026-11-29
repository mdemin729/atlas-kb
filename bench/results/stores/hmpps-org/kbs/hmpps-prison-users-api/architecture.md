---
title: Architecture
summary: Context, containers and components of hmpps-prison-users-api, the design decisions behind its sync lock, audit and event publishing, and how the source tree maps to them.
order: 10
sources:
  - build.gradle.kts
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi
  - src/main/resources/application.yml
  - helm_deploy/hmpps-prison-users-api/values.yaml
---

# Architecture

## Context

`hmpps-prison-users-api` is a single deployable Spring Boot (Kotlin) REST service. It owns a PostgreSQL copy of prison (NOMIS) staff users, their accounts, roles and caseloads. NOMIS is still the legacy source of truth: a separate migration/sync client pushes data in through `/sync/**` and verifies it through `/reconciliation/**`. The identity of the calling client is established by HMPPS Auth JWTs.

```mermaid
flowchart LR
  syncClient["Sync / migration client (NOMIS side)"]
  adminUi["Admin and auth clients (HMPPS Auth, DPS apps)"]
  api["hmpps-prison-users-api"]
  auth["HMPPS Auth (JWKS)"]
  db[("PostgreSQL (RDS)")]
  sns["SNS topic domainevents (hmpps-domain-events)"]
  consumers["Domain event subscribers"]

  syncClient -->|"PUT/DELETE /sync, GET /reconciliation"| api
  adminUi -->|"GET/PUT/POST /users/**"| api
  api -->|"validates JWT via jwk-set-uri"| auth
  api -->|"JPA + Flyway"| db
  api -->|"publishes prison-users.user.* events"| sns
  sns --> consumers
```

Which concrete clients call which endpoint is not stated in the repository; only the required roles are (see [Interfaces](interfaces.md)).

## Containers and components

One container (the Spring Boot app, port 8080), layered:

```mermaid
flowchart TD
  subgraph web["resource (REST controllers)"]
    UserResource
    UserManagementResource
    UserCaseloadManagementResource
    SyncResource
    ReconciliationResource
    ReferenceDataResource
  end
  subgraph svc["service"]
    UserService
    SyncService
    ReconciliationService
    ReferenceDataService
    SyncLockTemplate
    EventPublishService
    SnsService
    UserCleanupService
  end
  subgraph jpa["jpa (entities + repositories)"]
    entities["User, UserAccount, Caseload, UserRole, ..."]
    repos["Spring Data repositories"]
  end
  UserManagementResource --> UserService
  UserManagementResource --> EventPublishService
  SyncResource --> SyncService
  ReconciliationResource --> ReconciliationService
  UserService --> SyncLockTemplate
  SyncService --> SyncLockTemplate
  EventPublishService --> SnsService
  UserService --> repos
  SyncService --> repos
  UserCleanupService -->|"raw SQL"| repos
  repos --> entities
```

| Package (under `src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi`) | Role |
|---|---|
| `resource/` | Controllers with `@PreAuthorize` role checks and OpenAPI annotations |
| `service/` | Business logic, locking, SNS publishing, scheduled cleanup; `converters/` map entities to DTOs |
| `jpa/` | Hibernate entities (Envers `@Audited`) and `jpa/repository/` Spring Data repositories |
| `data/` | API DTOs and enums (`UserStatus`, `AccountStatus`, `UsageType`) |
| `config/` | Exception handler, OpenAPI, Clock, ShedLock, time zone |

Details: [Sync, reconciliation and locking](components/sync-and-locking.md), [User management and events](components/user-management-and-events.md), [Data model](data-model.md).

## Key design decisions

- **Per-user DB lock instead of optimistic concurrency.** `SyncLockTemplate` (`service/SyncLockTemplate.kt`) inserts a row into `sync_lock` keyed by `legacy_staff_id`; a duplicate-key failure means busy, so it retries every 50 ms up to 5 s (`sync.lock.*` in `application.yml`) and then yields HTTP 409. This serialises NOMIS sync writes and API edits (unlock, name, email, sign-in) for the same person across the 4 replicas in prod values.
- **Full audit via Hibernate Envers.** Entities are `@Audited`; `*_audit` tables and `revinfo` exist (migration `V1_4`). `UserCleanupService` purges inactive users after 7 years of audit age.
- **Events are best-effort.** `EventPublishService.publishEvent` catches and logs publish failures, so the DB change is not rolled back when SNS fails. Publishing happens in the controller after the service transaction completes.
- **Authentication is JWT resource-server only.** Roles come from the token; authorisation is per-method `@PreAuthorize`. `/reference-data/caseloads` has no role check (authentication only is not evidenced beyond the 401 response documentation).
- **DB flavours.** PostgreSQL in deployed environments (`spring.datasource.url` in `application.yml`); in-memory H2 in `PostgreSQL` mode under the `dev` profile. `db/prison-users_postgresql/V1_1__add_indexes.sql` is Postgres-specific.
- **Template leftovers.** `ExampleResource` (`/example/time`, role `ROLE_TEMPLATE_KOTLIN__UI`) is marked in code as to be removed.

## Directory map

| Path | Contents |
|---|---|
| `src/main/kotlin/.../prisonusersapi` | Application code (above) |
| `src/main/resources/db/prison-users` | Flyway migrations V1_0..V1_6 |
| `src/test/kotlin` | Integration tests (LocalStack, WireMock for HMPPS Auth) |
| `helm_deploy/` | Helm chart values per environment |
| `async-api.yml` | AsyncAPI description of published events |
| `.github/workflows` | CI/CD and security scans |
