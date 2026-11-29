---
title: Architecture
summary: Context, internal layers (controller, service, client, SQS listeners), design decisions and directory layout of the visits orchestration Spring Boot/Kotlin service.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/DomainEventListenerService.kt
  - helm_deploy/hmpps-manage-prison-visits-orchestration/values.yaml
---
# Architecture

The service is a stateless Spring Boot (Kotlin) API. It has **no database of its own**: every read and write is delegated to another HMPPS service over HTTP, and results are collated for the callers. Its only local state is a Spring cache of bank holidays (`config/CacheNames.kt`).

## Context

```mermaid
flowchart LR
  staffUi["Visits staff UI (book-a-prison-visit-staff-ui)"]
  publicUi["Public booking UI / other VSIP clients"]
  scheduler["visit-scheduler"]
  orch["hmpps-manage-prison-visits-orchestration"]
  auth["HMPPS Auth (sign-in)"]
  upstream["Other HMPPS APIs (prison-api, prisoner-search, registries, allocation, alerts, incentives, manage-users)"]
  govuk["www.gov.uk bank holidays"]
  sns["SNS topic domainevents"]
  queues["SQS prisonvisitsevents and prisonvisitswriteevents"]

  staffUi -->|"REST + JWT"| orch
  publicUi -->|"REST + JWT"| orch
  scheduler -->|"REST (VISIT_SCHEDULER role)"| orch
  orch -->|"client_credentials token"| auth
  orch -->|"WebClient"| scheduler
  orch -->|"WebClient"| upstream
  orch -->|"WebClient"| govuk
  sns --> queues
  queues -->|"SqsListener"| orch
```

Callers are authenticated by JWTs validated against `${hmpps.auth.url}/.well-known/jwks.json`. Outbound calls use a single OAuth2 `client_credentials` registration (`hmpps-api`, scopes `read, write`, credentials `SYSTEM_CLIENT_ID`/`SYSTEM_CLIENT_SECRET`), see `src/main/resources/application.yml`. Which frontend calls which route is only partly visible here: the README names the staff UI (`book-a-prison-visit-staff-ui`); public-booker routes imply a public-facing client, which is not determined from the repository.

## Components

```mermaid
flowchart TD
  subgraph web["HTTP layer"]
    ctrl["controller/* (Orchestration*Controller, PublicBookerController, PrisonerProfileController, VisitOrdersController, VisitPassesController)"]
    exh["config/OrchestrationExceptionHandler"]
  end
  subgraph logic["Service layer"]
    svc["service/* (VisitSchedulerService, PublicBookerService, PrisonerProfileService, ...)"]
  end
  subgraph events["Event layer"]
    dl["DomainEventListenerService"]
    wl["VisitFromExternalSystemEventListenerService"]
    notif["listeners/notifiers/* (one bean per event type)"]
  end
  subgraph out["Outbound clients"]
    cl["client/* (WebClient wrappers)"]
  end
  ctrl --> svc
  svc --> cl
  dl --> notif
  notif --> svc
  wl --> cl
```

| Layer | Package | Role |
|---|---|---|
| Controllers | `controller/` | Route constants + `@PreAuthorize` role checks; thin delegation to services |
| Services | `service/` | Aggregation and business rules, e.g. merging prison, prisoner-search, contact and visit data into a prisoner profile |
| Clients | `client/` | One class per upstream API; `config/WebClientConfiguration.kt` builds one authorised `WebClient` per base URL |
| DTOs | `dto/` | Own and mirrored upstream DTOs, grouped by upstream (`booker/registry`, `contact/registry`, `alerts/api`, `orchestration`, ...) |
| Event handling | `service/listeners/` | SQS entry points, event payload types, notifiers and validators. See [Event processing](components/event-processing.md) |
| Config | `config/` | Resource server security, WebClients, OpenAPI, Application Insights, exception handler |

## Key design decisions

- **Orchestration, not ownership.** Visit, session and booking data live in `visit-scheduler`; booker/visitor-request data in the booker registry; balances in `visit-allocation`. Controllers mostly re-expose upstream resources with extra composition (`/visits/{reference}/detailed`, `/prisoner/{prisonId}/{prisonerId}/profile`).
- **Machine-to-machine auth everywhere downstream.** A single client-credentials registration is reused for all upstreams, so the orchestration service's own role in each upstream matters, not the end user's.
- **Role-gated routes.** Controllers use `@PreAuthorize("hasAnyRole(...)")` with roles such as `VISIT_SCHEDULER` and `VSIP_ORCHESTRATION_SERVICE`; one visits route also allows `VSIP_ORCHESTRATION_SERVICE__HMPPS_INTEGRATION_API`.
- **Event routing by bean name.** `DomainEventListenerService.getNotifier` looks up a Spring bean whose name equals the event type string, so adding an event type means adding a `@Component("<eventType>")` notifier.
- **Per-event feature switches.** `EventFeatureSwitch` reads `feature.event.<eventType>` (default true) and the global `hmpps.sqs.enabled`.
- **Timeouts.** Every upstream has a 10s timeout (`api.timeout`), health checks 2s.
- **Tech choices.** JDK/Kotlin toolchain 25 (`build.gradle.kts`), `hmpps-kotlin-spring-boot-starter`, `hmpps-sqs-spring-boot-starter`, WebClient with coroutines, springdoc (enabled only in dev profile), Jackson 3 (`tools.jackson`).

## Deployment shape

Helm chart `helm_deploy/hmpps-manage-prison-visits-orchestration` (4 replicas by default, port 8080, image `ghcr.io/ministryofjustice/hmpps-manage-prison-visits-orchestration`). The ingress denies `/queue-admin/retry-all-dlqs`; a `retryDlqCronjob` is enabled. See [Development](development.md).

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../hmppsmanageprisonvisitsorchestration/` | All application code (packages above) |
| `src/main/resources/` | `application.yml`, `application-dev.yml`, `logback-spring.xml` |
| `src/test/` | Tests (not surveyed in detail) |
| `helm_deploy/` | Helm chart and `values-{dev,staging,preprod,prod}.yaml` |
| `.github/workflows/` | CI/CD pipeline and security scans |
| `Dockerfile`, `docker-compose.yml`, `example.env` | Container and local run setup |
