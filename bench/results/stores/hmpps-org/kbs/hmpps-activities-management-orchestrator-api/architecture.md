---
title: Architecture
summary: Context, component structure, design decisions and directory layout of the Kotlin/Spring Boot orchestrator that aggregates Activities API, Prisoner Search API and Prison API for the Activities Management UI.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/service/EventReviewService.kt
---

# Architecture

## Context

The service is a stateless backend-for-frontend (BFF)-style aggregator. Per `README.md` it is the backend for the Activities Management UI (`hmpps-activities-management`) and gets its data from the Activities Management API (`hmpps-activities-management-api`), aggregating responses. It has no database and no message queue.

```mermaid
flowchart LR
  ui["Activities Management UI<br/>(hmpps-activities-management)"]
  orch["hmpps-activities-management-orchestrator-api"]
  auth["HMPPS Auth<br/>(OAuth2 token + JWKS)"]
  act["Activities Management API"]
  ps["Prisoner Search API"]
  pr["Prison API"]
  ui -->|"REST + bearer JWT"| orch
  orch -->|"validate JWT via JWKS"| auth
  orch -->|"client_credentials token"| auth
  orch -->|"event review"| act
  orch -->|"prisoner lookups"| ps
  orch -->|"agency name"| pr
```

Callers are not identified in the code beyond the roles required (`ACTIVITY_HUB`, `ACTIVITY_ADMIN`, `VIEW_PRISONER_DATA`, `PRISONER_SEARCH`). The README names only the UI as consumer.

## Components

```mermaid
flowchart TD
  subgraph web["resource (controllers)"]
    erc["EventReviewController"]
    pc["PrisonController"]
    psc["PrisonerController"]
  end
  subgraph svc["service"]
    ers["EventReviewService"]
    prs["PrisonService"]
    pss["PrisonerSearchService"]
  end
  subgraph cl["client (WebClient)"]
    aac["ActivitiesApiClient"]
    pac["PrisonApiClient"]
    psac["PrisonerSearchApiClient"]
    retry["RetryApiService"]
  end
  erc --> ers
  pc --> prs
  psc --> pss
  ers --> aac
  ers --> pss
  ers --> prs
  prs --> pac
  pss --> psac
  aac --> retry
  pac --> retry
  psac --> retry
```

Layers: controller -> service -> client. `EventReviewService` is the only real orchestrator: it calls the Activities API, then enriches the result using the other two services (see [Event review component](components/event-review.md)). The other services are thin validation wrappers around one client each. See [Upstream clients](components/upstream-clients.md) for auth, timeouts and retries.

## Key design decisions

- **Coroutines over WebFlux client inside a servlet app.** Controllers and services are `suspend` functions; clients use `WebClient` with `awaitSingle()`. The dependency set has `spring-boot-starter-webflux` and springdoc `webmvc-ui`, and the exception handler references `NoResourceFoundException` from `org.springframework.web.servlet`, so the server stack is servlet/MVC (`server.tomcat` config) with WebClient only as HTTP client (`build.gradle.kts`).
- **Machine-to-machine auth for upstream calls.** All three upstream clients use the OAuth2 `client_credentials` grant with the same `SYSTEM_CLIENT_ID`/`SYSTEM_CLIENT_SECRET` (`application.yml`), not the caller's token. The caller token is only validated (JWT resource server) and checked for roles via `@PreAuthorize`.
- **No persistence.** Nothing is stored; every request fans out to upstreams.
- **Shared HMPPS starter.** `hmpps-kotlin-spring-boot-starter` provides `authorisedWebClient`, `healthWebClient`, `HealthPingCheck`, `ErrorResponse`, resource-server security.
- **Per-API timeouts and retries** are configured separately, and only transient failures are retried.
- **Swagger UI pinned** to webjar `5.34.1` for a dompurify CVE; `springdoc.swagger-ui.version` must match (`build.gradle.kts`, `application.yml`).

## Directory layout

Base package `uk.gov.justice.digital.hmpps.activitiesmanagementorchestratorapi` under `src/main/kotlin`:

| Directory | Contents |
|---|---|
| `resource/` | REST controllers and `@AuthApiResponses` annotation |
| `service/` | `EventReviewService`, `PrisonService`, `PrisonerSearchService` |
| `client/<api>/api`, `client/<api>/model` | Upstream clients and their response models (`activitiesapi`, `prisonapi`, `prisonersearchapi`); `RetryApiService` |
| `dto/` | Public response DTOs |
| `mapping/` | Extension functions `toDto()` from client models to DTOs |
| `config/` | `WebClientConfiguration`, `OpenApiConfiguration`, exception handler |
| `health/` | Health ping indicators |
| `common/` | `PrisonerNumber` |

Other top-level: `helm_deploy/` (chart and per-env values), `.github/workflows/`, `HTTP/` (IntelliJ HTTP client requests), `Dockerfile`, `run-local.sh`. See [Development](development.md).
