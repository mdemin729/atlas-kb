---
title: Architecture
summary: Context, module structure, key design decisions and directory-to-component mapping for the Subject Access Request API (Spring Boot/Kotlin orchestration layer).
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/subjectaccessrequestapi/SubjectAccessRequestApi.kt
  - helm_deploy/hmpps-subject-access-request-api/values.yaml
---

# Architecture

`hmpps-subject-access-request-api` is a single deployable Spring Boot (Kotlin) service. It is the **system of record for Subject Access Request (SAR) metadata**: who asked for a report, for which subject, which downstream services must contribute, and the request's lifecycle status. It does not generate the report itself; a separate worker (`hmpps-subject-access-request-worker`) claims pending requests through this API, and the UI (`hmpps-subject-access-request-ui`) creates and tracks them. Both are named in `README.md`; their code is not in this repository.

## Context view

```mermaid
flowchart LR
  ui["SAR UI (hmpps-subject-access-request-ui)"]
  worker["SAR worker (hmpps-subject-access-request-worker)"]
  support["Support / admin users"]
  api["hmpps-subject-access-request-api"]
  db[("PostgreSQL (RDS)")]
  auth["HMPPS Auth"]
  docs["Document API (document-storage)"]
  svcs["Product services (per service_configuration.url)"]
  refdata["Reference-data APIs: prison-register, locations-api, nomis-mappings-api, external-users-api, nomis-user-roles-api, sar-and-delius-api, manage-users-api"]
  notify["GOV.UK Notify"]
  slack["Slack"]
  obs["Sentry and Azure Application Insights"]

  ui -->|"REST /api"| api
  worker -->|"claim, complete, service-errors"| api
  support -->|"REST /api/admin, /api/services, /api/templates"| api
  api --> db
  api -->|"JWT validation, client_credentials token"| auth
  api -->|"download and purge report files"| docs
  api -->|"health ping, GET /subject-access-request/template"| svcs
  api --> refdata
  api -->|"emails"| notify
  api -->|"alerts"| slack
  api --> obs
```

Callers authenticate with HMPPS Auth JWTs; the API checks Spring Security roles (see [Interfaces](interfaces.md)). Outbound calls use a single OAuth2 `client_credentials` registration, `sar-client` (`src/main/resources/application.yml`), scope `read`.

## Container / component view

There is one container; internally it is layered package-by-layer under `uk.gov.justice.digital.hmpps.subjectaccessrequestapi`:

```mermaid
flowchart TD
  subgraph web["controllers/"]
    sarC["SubjectAccessRequestController /api"]
    adminC["AdminController /api/admin"]
    svcC["ServicesController /api/services"]
    tmplC["TemplateVersionController /api/templates"]
    devC["DeveloperToolsController (flag)"]
  end
  subgraph biz["services/"]
    sarS["SubjectAccessRequestService"]
    cfgS["ServiceConfigurationService"]
    tvS["TemplateVersionService / TemplateVersionHealthService"]
    notif["NotificationService / SlackNotificationService / AlertsService"]
  end
  subgraph jobs["timed/"]
    sched["@Scheduled + ShedLock jobs"]
  end
  subgraph out["client/"]
    clients["DocumentStorageClient, UserDetailsClient, LocationsClient, ..."]
  end
  repo["repository/ (Spring Data JPA)"]
  health["health/SarServicesHealthIndicator"]

  web --> biz
  jobs --> biz
  jobs --> out
  biz --> repo
  biz --> out
  health --> biz
  repo --> pg[("PostgreSQL")]
```

| Part | Responsibility | Detail page |
|---|---|---|
| `controllers/` | REST surface, role checks (`@PreAuthorize`), OpenAPI annotations | [Interfaces](interfaces.md) |
| `services/SubjectAccessRequestService.kt` | create/claim/complete/cancel/restart/duplicate requests, overdue queries, admin summary | [Flows](flows.md) |
| `services/ServiceConfigurationService.kt`, `TemplateVersion*Service.kt` | registry of downstream services and their template versions/health | [Template versions and service registry](components/template-versions-and-services.md) |
| `timed/` | archiving, name-cache refresh, alert jobs, template health polling | [Scheduled jobs and alerts](components/scheduled-jobs-and-alerts.md) |
| `client/` | WebClient wrappers for external APIs and Slack | [Interfaces](interfaces.md) |
| `config/WebClientConfiguration.kt` | one authorised `WebClient` bean per upstream plus health clients | below |
| `models/`, `repository/`, `db/migration` | JPA entities, repositories, Flyway | [Data model](data-model.md) |

## Key design decisions

- **Orchestration, not generation.** Report rendering lives in the worker. The API stores state and arbitrates work: `claimSubjectAccessRequest` atomically updates `claimDateTime`/`claimAttempts` only if the previous claim is older than 30 minutes (`SubjectAccessRequestService.kt:237`), which lets several workers poll safely.
- **Registry-driven fan-out.** Which services a SAR touches is data (`service_configuration` rows), not code. `createSubjectAccessRequest` resolves each requested service name to a row or rejects with 400. Per-service base URLs are used dynamically by `DynamicServicesClient` and `DynamicTemplateClient` (`dynamicHealthWebClient` / `dynamicTemplateWebClient` beans with an empty base URL, `WebClientConfiguration.kt:77-82`).
- **Reports are time-boxed.** Pending requests older than 48 h are forced to `Errored`; files and rows are archived after 7 days and archive rows deleted after 365 days (`application.yml`, `application.archive-requests`, `application.delete-archives`). The report file itself is held in the external Document API, never in this DB.
- **Multi-replica safety via ShedLock.** `replicaCount: 4` in `helm_deploy/hmpps-subject-access-request-api/values.yaml`, so scheduled jobs use `@SchedulerLock` backed by the `shedlock` table. Not every job is locked: the user/prison/location refresh jobs have no `@SchedulerLock` and run on every replica.
- **Alerting is first-class.** Slack (bot token), Sentry, Application Insights custom events and GOV.UK Notify emails are all used; thresholds live in `application.alerts.*`.
- **Shared HMPPS libraries.** `hmpps-kotlin-spring-boot-starter` supplies auth and WebClient helpers (`authorisedWebClient`, `healthWebClient`); `hmpps-subject-access-request-lib` supplies `TemplateValidator` for Mustache templates.
- **Health endpoint doubles as a dashboard.** `SarServicesHealthIndicator` ("sarServiceApis") pings every registered service and reports template health, always returning overall `UP` with per-service details.
- **Two Flyway dialect folders.** `spring.flyway.locations: classpath:db/migration,db/migration_{vendor}` allows H2 (tests) and PostgreSQL variants for statements that differ (ids, backlog tables).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../subjectaccessrequestapi/` | application code (packages above) |
| `src/main/resources/application*.yml` | configuration; `application-dev.yml` for dev profile |
| `src/main/resources/db/migration`, `migration_h2`, `migration_postgresql` | Flyway migrations |
| `src/main/resources/db/data/dev` | dev seed data for `service_configuration` |
| `scripts/db-data/` | per-environment SQL to create service configuration rows |
| `db/dev/` | local DB bootstrap SQL (`schema.sql`, `roles.sql`) |
| `helm_deploy/` | Helm chart and per-environment values (`values-dev/preprod/prod.yaml`) |
| `.github/workflows/` | CI/CD and security scans |
| `docker-compose*.yml`, `Dockerfile` | local dependencies and the container image |

The `AGENTS.md` file says test stubs live in `wiremock/`, but no such directory exists in this checkout (not determined from the repository).
