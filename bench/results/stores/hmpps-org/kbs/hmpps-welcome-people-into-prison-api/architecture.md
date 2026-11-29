---
title: Architecture
summary: Context, module structure, design decisions and directory map of the Spring Boot/Kotlin API behind Welcome People Into Prison and body scan recording.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/config/WebClientConfiguration.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/config/ResourceServerConfiguration.kt
  - README.md
---

# Architecture

## Context

`hmpps-welcome-people-into-prison-api` is a single deployable Spring Boot (Kotlin) service. Its caller is the `welcome-people-into-prison-ui` frontend (named in `README.md`), which calls it with an HMPPS Auth JWT. The API holds almost no data of its own: it orchestrates upstream HMPPS/MoJ APIs and records one table of confirmed arrivals in PostgreSQL.

```mermaid
flowchart LR
  ui["welcome-people-into-prison-ui"]
  dpr["Digital Prison Reporting (DPR) consumers"]
  subgraph api["hmpps-welcome-people-into-prison-api"]
    wpip["welcometoprison package"]
    scan["bodyscan package"]
    cfg["config package"]
  end
  db[("PostgreSQL: confirmed_arrival")]
  auth["HMPPS Auth (sign-in)"]
  prison["prison-api"]
  psearch["prisoner-search"]
  preg["prison-register"]
  basm["BASM (Book a Secure Move) API"]
  mu["manage-users-api"]
  ui -->|"REST + JWT"| api
  dpr -->|"/definitions, /reports"| api
  api --> db
  api -->|"JWKS, client credentials"| auth
  wpip --> prison
  wpip --> psearch
  wpip --> preg
  wpip --> basm
  scan --> prison
  api --> mu
```

## Modules

| Package (`uk.gov.justice.digital.hmpps.…`) | Responsibility |
|---|---|
| `welcometoprison.resources` | REST controllers (arrivals, recent arrivals, transfers, temporary absences, court returns, unexpected arrivals, prisoner match, prison info, imprisonment statuses, CSV events) |
| `welcometoprison.model.arrivals` | `ArrivalsService` (expected arrivals from BASM, enriched with prisoner-search matches), `ConfirmationService` (decides new/recall/new-booking/court-return), `RecentArrivalsService`, fuzzy `search` package, CSV conversion |
| `welcometoprison.model.basm` | `BasmClient` (JSON:API client for BASM), `BasmService`, JSON:API deserializer |
| `welcometoprison.model.prison` | `PrisonApiClient`, `PrisonRegisterClient`, `PrisonService`; sub-packages `prisonersearch`, `transfers`, `temporaryabsences`, `courtreturns` |
| `welcometoprison.model.confirmedarrivals` | JPA entity `ConfirmedArrival`, repository, `ArrivalListener` that persists and emits telemetry |
| `bodyscan` | Body scan limit status and recording; `BodyScanPrisonApiClient` goes to prison-api personal-care-needs endpoints |
| `config` | Security (`ResourceServerConfiguration`, `AuthAwareTokenConverter`), `WebClientConfiguration`, health indicators, exception handling, OpenAPI, App Insights |

The `README.md` also mentions an `archunit` test package that guards the package structure.

## Key design decisions

- **Token pass-through for prison-api and prisoner-search.** `WebClientConfiguration.addAuthHeaderFilterFunction` copies the caller's bearer token from the security context into outgoing requests, and throws if the principal is not an `AuthAwareAuthenticationToken`. Prison-api writes therefore run as the end user (NOMIS username) with the roles the caller holds (`BOOKING_CREATE`, `TRANSFER_PRISONER`, scope `write`).
- **Client credentials for BASM and manage-users.** The `basm-api` registration uses `client_credentials` against BASM's own `/oauth/token`; `WELCOME_PEOPLE_INTO_PRISON_API` / `DPR_LIB_API` registrations use HMPPS Auth (`application.yml`). `BasmClient` also sends the caller name in `X-Current-User`.
- **Blocking style on a WebClient.** Controllers are servlet MVC (`springdoc-openapi-starter-webmvc-ui`); `WebClient` calls are `.block()`ed.
- **Authorisation by role per endpoint** via `@PreAuthorize` (`@EnableMethodSecurity`), stateless sessions, CSRF disabled. Public paths: `/health/**`, `/info`, `/ping`, swagger/api-docs.
- **Confirmation records arrivals in the same transaction.** Services are `@Transactional`; after a successful prison-api call, `ArrivalListener.arrived` saves a `ConfirmedArrival` row and emits a `Arrival` App Insights event. Confirmed arrivals are filtered out of the BASM-derived arrivals list (`ArrivalsService.getArrivals`).
- **Template sync.** The project tracks `hmpps-template-kotlin` (sync instructions in `README.md`).

## Directory map

| Path | Content |
|---|---|
| `src/main/kotlin/.../welcometoprison`, `bodyscan`, `config` | Application code (above) |
| `src/main/resources/db/migration/common` | Flyway migrations |
| `src/main/resources/reports/arrivals-report.json` | DPR report definition |
| `helm_deploy/` | Helm chart and per-environment values |
| `.github/workflows/` | CI/CD and security scans |

See [Interfaces](interfaces.md), [Flows](flows.md), [Data model](data-model.md), [Development](development.md).
