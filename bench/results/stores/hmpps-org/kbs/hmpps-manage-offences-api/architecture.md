---
title: Architecture
summary: Context, containers and design decisions of hmpps-manage-offences-api, a Spring Boot/Kotlin service that mirrors SDRS offence data and syncs it to NOMIS via prison-api.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/config/SchedulerConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/SDRSService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/OffenceService.kt
---

# Architecture

`hmpps-manage-offences-api` is a single deployable Spring Boot (Kotlin, JDK 25) service. It is the HMPPS system of record for criminal offences and offence *schedules* (legislative lists such as PCSC, SDS early-release exclusions, Schedule 19ZA/TORERA). It pulls offence reference data from the HMCTS Standing Data Reference Service (SDRS), stores it in PostgreSQL, serves it to other HMPPS services over REST, pushes it to NOMIS through prison-api, and announces changes on the HMPPS domain-events SNS topic.

## Context view

```mermaid
flowchart LR
  consumers["HMPPS consumer services and UIs"]
  admins["Admin users (ROLE_MANAGE_OFFENCES_ADMIN etc.)"]
  moo["hmpps-manage-offences-api"]
  sdrs["SDRS (HMCTS Standing Data Reference Service)"]
  prison["prison-api (NOMIS)"]
  auth["HMPPS Auth"]
  s3["S3 bucket mojap-manage-offences (Analytical Platform)"]
  sns["HMPPS domain events SNS topic"]
  db[("PostgreSQL (RDS)")]
  consumers -->|"REST + JWT"| moo
  admins -->|"REST + JWT"| moo
  moo -->|"POST sdrsApi"| sdrs
  moo -->|"client credentials / user token"| prison
  moo -->|"JWKS, token endpoint"| auth
  moo -->|"S3 Select on parquet"| s3
  moo -->|"manage-offences.offence.changed"| sns
  moo --> db
```

## Containers and components

There is one runtime container; its internals are layered conventionally under `src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/`.

```mermaid
flowchart TD
  subgraph web["resource (REST controllers)"]
    oc["OffenceController"]
    sc["ScheduleController"]
    ac["AdminController"]
    hc["ChangeHistoryController"]
  end
  subgraph svc["service"]
    os["OffenceService"]
    ss["ScheduleService / IsOffenceInScheduleService"]
    sd["SDRSService"]
    ho["HoCodeService"]
    ev["EventService"]
    ad["AdminService (feature toggles)"]
  end
  subgraph clients["outbound clients"]
    sdc["SDRSApiClient"]
    pac["PrisonApiClient / PrisonApiUserClient"]
    s3s["AwsS3Service"]
  end
  repo["repository (Spring Data JPA)"]
  oc --> os
  sc --> ss
  ac --> ad
  hc --> os
  sd --> sdc
  os --> pac
  ho --> s3s
  ev --> repo
  os --> repo
  sd --> repo
  ss --> repo
```

| Part | Responsibility | Detail page |
|---|---|---|
| `resource/` | REST controllers, `@PreAuthorize` role checks, `@Cacheable` on list endpoints | [Interfaces](interfaces.md) |
| `service/SDRSService.kt`, `SDRSApiClient.kt` | Full and delta load of offences from SDRS | [Data sync](components/data-sync.md) |
| `service/OffenceService.kt`, `PrisonApiClient.kt` | Push offences to NOMIS | [Data sync](components/data-sync.md) |
| `service/HoCodeService.kt`, `AwsS3Service.kt` | Home Office code load from S3 parquet | [Data sync](components/data-sync.md) |
| `service/EventService.kt` | Outbox publisher for domain events | [Data sync](components/data-sync.md) |
| `service/ScheduleService.kt`, `IsOffenceInScheduleService.kt`, `ScheduleVisibilityService.kt` | Schedules, PCSC/SDS markers, DRAFT visibility | [Schedules](components/schedules.md) |
| `config/` | Security, caches, scheduler/ShedLock, WebClients, OpenAPI | [Development](development.md) |
| `entity/`, `repository/`, `resources/migration/` | JPA model and Flyway migrations | [Data model](data-model.md) |

## Key design decisions

- **SDRS is the source of truth, local DB is a read model.** Offences are loaded per SDRS "cache" (`enum/SdrsCache.kt`: `offence_A`..`offence_Z` plus `getApplications` and `getMojOffence`). Delta loads run every 10 minutes; a nightly job re-reads from 24 hours before the last successful load because the SDRS cache can miss updates (comment in `SDRSService.kt`).
- **Feature toggles gate every background job.** `enum/Feature.kt` defines `FULL_SYNC_NOMIS`, `DELTA_SYNC_NOMIS`, `FULL_SYNC_SDRS`, `DELTA_SYNC_SDRS`, `SYNC_HOME_OFFICE_CODES`, `PUBLISH_EVENTS`, `T3_OFFENCE_EXCLUSIONS`. They live in the DB (`feature_toggle`) and are changed through `PUT /admin/toggle-feature`. Delta jobs skip when the matching full sync is enabled.
- **Multi-replica safety through ShedLock.** Helm runs 4 replicas (`helm_deploy/hmpps-manage-offences-api/values.yaml`); every `@Scheduled` job carries `@SchedulerLock` backed by a JDBC lock provider (`SchedulerConfiguration.kt`; table from migration `V8__shedlock.sql`). The scheduler is disabled in the `test` profile.
- **Transactional outbox for events.** Changes insert rows in `event_to_raise`; `EventService.publishEvents` publishes to SNS and deletes only successfully published rows.
- **Two auth modes towards prison-api.** `PrisonApiClient` uses client-credentials (registration `prison-api`, credentials `SYSTEM_CLIENT_ID`/`SYSTEM_CLIENT_SECRET`); `PrisonApiUserClient` forwards the caller's `Authorization` header so NOMIS changes made by admin users are attributed to them.
- **In-memory caches** (`ConcurrentMapCacheManager`) for expensive list endpoints, evicted every 2 hours (HO-code lookup every 14 days). With several replicas each pod has its own cache.
- **Schema managed only by Flyway** (`ddl-auto: none`); many migrations are data seeds for schedules.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../manageoffencesapi/` | Application code (`resource`, `service`, `entity`, `repository`, `model`, `enum`, `config`, `health`) |
| `src/main/resources/migration/common` | Flyway migrations V1..V75 (shared) |
| `src/main/resources/migration/postgres` | Postgres-only migrations (`V69__create_dpr_user.sql`, `V76__fix_encouragement_drift.sql`) |
| `helm_deploy/` | Helm chart values per environment |
| `.github/workflows/` | CI/CD and security scans |
| `src/test/` | Unit and integration tests (not documented in depth here) |
