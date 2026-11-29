---
title: Architecture
summary: Context, container and component view of the Spring Boot/Kotlin categorisation API, its design decisions, and how the source directories map to responsibilities.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/config/ResourceServerConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsoffendercategorisationapi/config/WebClientConfiguration.kt
  - helm_deploy/hmpps-offender-categorisation-api/values.yaml
---

# Architecture

`hmpps-offender-categorisation-api` is a single deployable Spring Boot (Kotlin, JVM 25) service. It is a back-end companion to the separate **Offender Categorisation** web application (`ministryofjustice/offender-categorisation`, per `README.md`). It shares that application's PostgreSQL database (`form-builder`) and adds functionality that was moved out of it: security review submission, prisoner risk-profile calculation, VIPER score lookup, subject access request (SAR) output, and operational reports.

## Context view

```mermaid
flowchart LR
  catApp["Offender Categorisation web app (not in this repo)"]
  sarSvc["HMPPS Subject Access Request service"]
  api["hmpps-offender-categorisation-api"]
  auth["HMPPS Auth (hmpps-auth)"]
  db[("PostgreSQL form-builder")]
  s3[("S3 bucket risk-profiler-s3-bucket")]
  sqs[["SQS domaineventsqueue"]]
  cron["Kubernetes CronJobs (curl)"]
  ups["Upstream HMPPS APIs"]
  catApp -->|"POST /security/review, GET /risk/viper"| api
  sarSvc -->|"GET /subject-access-request"| api
  cron -->|"GET report/poll endpoints"| api
  sqs -->|"prisoner released events"| api
  api --> db
  api -->|"reads VIPER CSV"| s3
  api -->|"client credentials token"| auth
  api -->|"REST"| ups
```

Upstream HMPPS APIs: prison-api, prisoner-search, prisoner-alerts-api, incident-reporting-api, manage-adjudications-api, assess-risks-and-needs, manage-offences-api, probation-offender-search, prison-register. See [Interfaces](interfaces.md).

## Container / component view

There is one container (the Spring Boot app, port 8080, 2 replicas in dev, 4 by default) plus Kubernetes CronJobs that call it over HTTP.

```mermaid
flowchart TD
  subgraph web["Inbound"]
    ctl["controllers/ (RiskController, SecurityController)"]
    res["resource/ (PrisonerRiskCalculation, PrsEligibility, ReleasedPrisoners...)"]
    lst["listener/PrisonerEventListener"]
    sch["@Scheduled: CsvProcessorService, CsvHousekeepingService"]
    sar["SubjectAccessRequestService (hmpps-kotlin starter)"]
  end
  subgraph core["Services"]
    form["FormService / CategorisationCancellationService"]
    risk["services/risk (Poller, Calculator, ViperService)"]
    prs["services/prs (PrsEligibilityService)"]
    file["services/file (S3FileService, DataService)"]
  end
  subgraph out["Outbound"]
    cli["client/ (WebClient wrappers)"]
    repo["repository/ (Spring Data JPA)"]
    mem["repository/file/ViperRepository (in-memory)"]
  end
  ctl --> form
  ctl --> risk
  res --> risk
  res --> prs
  lst --> form
  sch --> file --> mem
  risk --> mem
  risk --> cli
  prs --> cli
  form --> repo
  form --> cli
  sar --> repo
  risk --> repo
```

## Key design decisions

- **Shared database, Flyway baseline.** The schema is owned by the legacy Offender Categorisation app; `V1_0__existing.sql` re-creates it with `create table if not exists`, and `baselineOnMigrate: true` lets Flyway adopt the existing DB (`application.yml`). `V2_0__risk_profile.sql` adds only `prisoner_risk_profile`. JPA `ddl-auto: none`.
- **Machine-to-machine auth everywhere.** One client-credentials pair (`api.client.admin.id` / `.secret`) is registered under ten Spring OAuth2 client registrations (one per upstream API, `application.yml`), each wired to its own `WebClient` in `config/WebClientConfiguration.kt`. Each client also has a `*HealthWebClient` used by `health/HealthCheck.kt` ping checks.
- **Blocking style over WebClient.** Clients call `.block()`; the app is servlet-based (`spring-boot-starter-webmvc`) and uses WebClient only as an HTTP client. Coroutines are used only in the S3 code (`aws.sdk.kotlin:s3`).
- **Cron-by-curl.** Long-running batch work is exposed as unauthenticated-by-JWT GET endpoints so that Helm CronJobs (`helm_deploy/.../templates/*.yaml`) can trigger them with `curl`. `ResourceServerConfiguration` marks these paths `permitAll`; they rely on being reachable only inside the cluster (ingress allowlist `internal`). This is a deliberate trade-off to be aware of when adding endpoints.
- **VIPER scores held in memory.** The latest `VIPER_2_*` CSV from S3 is parsed into an in-process map (`ViperRepository`); there is no DB table for it. See [Risk profiling](components/risk-profiling.md).
- **Event-driven cancellation.** Released prisoners trigger cancellation of in-flight categorisations via SQS; a report/update endpoint backs this up for missed events. See [Flows](flows.md).

## Directory layout

Base package `uk.gov.justice.digital.hmpps.hmppsoffendercategorisationapi` under `src/main/kotlin/`:

| Directory | Responsibility |
|---|---|
| `controllers/` | OpenAPI-annotated JWT-protected endpoints (`ROLE_SYSTEM_USER`) |
| `resource/` | Cluster-internal operational endpoints (no JWT) |
| `listener/` | SQS listener and event DTOs |
| `services/`, `services/risk`, `services/prs`, `services/file` | Business logic |
| `client/` | One class per upstream API |
| `config/` | Security, WebClient, S3, OpenAPI, App Insights, exception handler |
| `model/entity/`, `repository/` | JPA entities (`offendercategorisation`, `riskprofiler` schemas) and Spring Data repositories |
| `model/response`, `dto/` | Response and upstream DTOs, SAR response shape |
| `health/` | Health indicators (upstream pings, S3) |
| `src/main/resources/db/migration/common` | Flyway SQL |
| `helm_deploy/` | Helm chart, per-environment values, CronJobs |
| `localstack/` | S3 bucket seeding for local runs |
