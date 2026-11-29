---
title: Architecture
summary: Context, components, design decisions and directory map of the reactive Kotlin staff-lookup API that mirrors Microsoft Graph users into Postgres.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsstafflookupservice/service/IndexingService.kt
  - helm_deploy/hmpps-staff-lookup-service/values.yaml
---

# Architecture

## Context

The service is a read-mostly API. Consumers search HMPPS staff by e-mail fragment. The data is not owned here: it is periodically copied from Microsoft Entra ID (Azure AD) via the Microsoft Graph `/v1.0/users` endpoint into the service's own PostgreSQL database.

```mermaid
flowchart LR
  consumer["HMPPS consumer services"] -->|"GET /staff/search (JWT)"| svc["hmpps-staff-lookup-service"]
  hmppsAuth["HMPPS Auth (sign-in)"] -->|"JWKS for token validation"| svc
  svc -->|"GET /v1.0/users (client credentials)"| msGraph["Microsoft Graph"]
  svc -->|"token request"| entra["login.microsoftonline.com"]
  svc <-->|"R2DBC / Flyway"| pg[("PostgreSQL (RDS)")]
  cron["refresh-cronjob (K8s CronJob)"] -->|"POST /admin/refresh-staffs"| svc
```

## Components

```mermaid
flowchart TD
  sc["SearchController"] --> sss["SearchStaffService"] --> sr["StaffRepository (staff)"]
  ic["IndexingController"] --> is["IndexingService"]
  is --> iss["IndexingStatusService (build_status)"]
  is --> mgc["MicrosoftGraphClient"]
  is --> dws["DatabaseWriteService"] --> str["StaffTempRepository (staff_temp)"]
  is --> sts["SwapStaffTablesService (swap-staff-tables.sql)"]
  is --> wu["WarmUpDatabaseService"] --> sr
```

| Part | Responsibility | Files |
|---|---|---|
| Controllers | `GET /staff/search`, hidden `POST /admin/refresh-staffs` | `controller/SearchController.kt`, `controller/IndexingController.kt` |
| Indexing | Pages through Graph, filters, writes to `staff_temp`, swaps, warms | `service/IndexingService.kt`, `DatabaseWriteService.kt`, `SwapStaffTablesService.kt`, `WarmUpDatabaseService.kt` |
| Graph client | OAuth2 client-credentials WebClient, paging | `client/MicrosoftGraphClient.kt`, `config/WebClientConfiguration.kt` |
| Security | JWT resource server | `config/ReactiveResourceServerConfiguration.kt`, `ReactiveAuthAwareTokenConverter.kt` |
| Persistence | Coroutine repositories, entities | `db/` |
| Observability | Application Insights, client tracking filter, health | `config/ApplicationInsightsConfiguration.kt`, `ClientTrackingWebFilter.kt`, `health/` |

See [flows](flows.md) and [data model](data-model.md).

## Key design decisions

- **Reactive stack with coroutines**: `spring-boot-starter-webflux` and R2DBC; `spring-boot-starter-web`/Tomcat are excluded in `build.gradle.kts`. Flyway still needs JDBC, so both JDBC and R2DBC are configured against the same DB in `application.yml`.
- **Local copy instead of live Graph queries**: search uses a Postgres `pg_trgm` GIN index on `email` for fast `LIKE '%x%'`.
- **Double-buffered tables**: data is loaded into `staff_temp`, then renamed over `staff` in one transaction, so searches never see a half-built index.
- **Admin endpoint is permitted in app but blocked at ingress**: `/admin/**` is `permitAll` in the security chain, but the nginx server-snippet in `helm_deploy/hmpps-staff-lookup-service/values.yaml` returns 401 for `/admin/` externally. The CronJob calls the in-cluster service URL directly, bypassing ingress.
- **Idempotent refresh**: `checkBuildRequired=true` (default) skips the build if one already succeeded today (`IndexingStatusService`). The cron runs hourly so failures are retried.
- **Only `@justice.gov.uk` users with a first name** are stored (`email.domain` in `application.yml`; `DatabaseWriteService`).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../hmppsstafflookupservice/` | Application code (packages above) |
| `src/main/resources/db/migration/` | Flyway `V1_0`–`V1_3` migrations |
| `src/main/resources/swap-staff-tables.sql` | Table swap script |
| `helm_deploy/` | Helm chart, per-env values, CronJob template |
| `.github/workflows/` | Pipeline and security scans |
