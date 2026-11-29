---
title: Architecture
summary: C4-style context and component view of the Health and Medication API, with design decisions (Prison API for smoker status, soft-delete merges, field history) and directory-to-component mapping.
order: 10
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication
  - build.gradle.kts
  - src/main/resources/application.yml
  - helm_deploy/hmpps-health-and-medication-api/values.yaml
  - architecture-decision-record
---
# Architecture

## Context

The service is a single Spring Boot (Kotlin) application, deployed to HMPPS Cloud Platform (Kubernetes via Helm). It owns dietary, allergy and catering data for people in prison. Smoker status is **not** stored locally: it is written through to Prison API (NOMIS).

```mermaid
flowchart LR
  clients["DPS UIs and other HMPPS services"]
  sar["HMPPS Subject Access Request service"]
  dpr["Digital Prison Reporting (read-only DB user)"]
  subgraph hm["hmpps-health-and-medication-api"]
    api["Spring Boot API"]
  end
  auth["HMPPS Auth"]
  psearch["Prisoner Search"]
  papi["Prison API"]
  db[("PostgreSQL (RDS)")]
  sns["SNS topic hmppseventtopic"]
  sqs["SQS queue hmppsdomaineventsqueue"]
  clients -->|"REST + JWT"| api
  sar -->|"GET /subject-access-request"| api
  dpr -->|"SQL read"| db
  api -->|"JWKS, client credentials token"| auth
  api -->|"prisoner and prison lookups"| psearch
  api -->|"smoker status, offender location"| papi
  api --> db
  api -->|"publishes dietary updated"| sns
  sqs -->|"prisoner received/released/cell move/merged"| api
```

## Components

All code is under `src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication`.

| Component | Package | Responsibility |
|---|---|---|
| REST resources | `resource` | `HealthAndMedicationResource`, `PrisonsResource`, `ReferenceDataDomainResource`, `ReferenceDataCodeResource`; role checks via `@PreAuthorize`. DTOs in `resource/dto`. |
| Services | `service` | `PrisonerHealthService` (core logic: read, bulk-by-prison with filters, update diet/allergy, smoker, complete merge), `PrisonerLocationService`, `ReferenceData*Service`, `SubjectAccessRequestService`. |
| Events | `service/event` | `DomainEventsListener` (SQS in), `DomainEventsPublisher` (SNS out), `DomainEventService`, handlers in `handler/`. See [Flows](flows.md). |
| Persistence | `jpa`, `jpa/repository` | JPA entities, repositories, JSON converter. See [Data model](data-model.md). |
| Clients | `client`, `config/WebClientConfiguration.kt` | `PrisonApiClient`, `PrisonerSearchClient` on WebClient with OAuth2 client credentials. |
| Validation | `annotation`, `validator` | Reference-data ID validation on request payloads. |
| Config | `config` | WebClient beans, exception handler, OpenAPI, clock, event properties. |
| Health | `health/HealthPingCheck.kt` plus health WebClients | `/health` includes downstream pings (HMPPS Auth, Prisoner Search, Prison API). |

## Key design decisions

- **Smoker status lives in NOMIS.** `PrisonerHealthService.updateSmokerStatus` only calls Prison API `PUT /api/offenders/{offenderNo}/smoker`; there is no local table. The SAR service says smoker data is reported via the existing NOMIS SAR process (`SubjectAccessRequestService.kt`).
- **Two Prison API clients.** `prisonApiClient` (`@Primary`) uses a request-scoped, username-aware token so NOMIS records the real user; `systemPrisonApiClient` uses plain client credentials and is used by `PrisonerLocationService` for event-driven work (`config/ClientConfiguration.kt`, `WebClientConfiguration.kt`).
- **Denormalised location cache.** `PrisonerLocation` (prison, top location level, last admission date) is stored to support prison-wide filtering and sorting. Prisoner Search is used when the data is known to be indexed; for cell-move events Prison API is used because Prisoner Search may lag (`PrisonerCellMoveHandler.kt`).
- **Audit via field history.** Each change writes `FieldHistory` snapshots and updates `FieldMetadata`; this feeds both the API's per-field "last modified" metadata and the SAR report.
- **Merges are soft.** A prisoner merge does not copy data automatically. `PrisonerMergedHandler` only emits an OpenTelemetry span event `diet-and-allergy-merge-incomplete`; staff then call `PUT /prisoners/{prisonerNumber}/merge-completion`, which re-parents history and soft-deletes the child record (`deleted_at`, `deletion_reason`).
- **Events are feature-flagged.** Publishing is gated by `events.publish` (false by default, true in dev); the SQS listener only exists when `hmpps.sqs.enabled=true`.
- **Naming ADRs.** Prefer "prisoner" over "offender"; singular table names (`architecture-decision-record/0001-*.md`, `0002-*.md`).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../healthandmedication` | Application code, packages above |
| `src/main/resources/db/migration/common` | Flyway migrations `V1`–`V22` |
| `src/main/resources/application*.yml` | Config (`application-dev.yml` for local/dev profile) |
| `src/main/resources/sar` (referenced) | SAR mustache template path `/sar/templates/sar_template.mustache` |
| `helm_deploy/` | Helm chart values per environment |
| `.github/workflows/` | CI/CD and security scans |
| `readme/`, `architecture-decision-record/` | Documentation |
