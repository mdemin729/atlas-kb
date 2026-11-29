---
title: Architecture
summary: C4-style context, container and component view of the Book a Video Link API, with key design decisions and the mapping from packages to responsibilities.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/facade/BookingFacade.kt
  - helm_deploy/hmpps-book-a-video-link-api/values.yaml
---

# Architecture

`hmpps-book-a-video-link-api` is a Kotlin / Spring Boot REST API. It is the back end for the "Book a Video Link" (BVLS) front end, which lets court and probation users book video link hearings and meetings with people in prison. It owns the booking data in its own PostgreSQL database and keeps other HMPPS systems in sync through domain events and calls to the Activities & Appointments API.

## Context view

```mermaid
flowchart LR
  courtUser["Court / probation / prison users"]
  frontend["Book a Video Link UI (BVLS_FRONTEND_URL)"]
  api["hmpps-book-a-video-link-api"]
  auth["HMPPS Auth"]
  db[("PostgreSQL (RDS)")]
  sns["SNS topic domainevents"]
  sqs["SQS queue bvls + DLQ"]
  aa["Activities & Appointments API"]
  lip["Locations Inside Prison API"]
  ps["Prisoner Search API"]
  mu["Manage Users API"]
  ov["Official Visits API"]
  notify["GOV.UK Notify"]
  sar["Subject Access Request service"]
  courtUser --> frontend --> api
  api -->|"JWT validation, client credentials"| auth
  api --> db
  api -->|"publishes events"| sns
  sns --> sqs
  sqs -->|"consumed"| api
  api --> aa
  api --> lip
  api --> ps
  api --> mu
  api --> ov
  api -->|"emails"| notify
  sar -->|"SAR template + data"| api
```

Callers authenticate with HMPPS Auth JWTs and are authorised by role (`BOOK_A_VIDEO_LINK_ADMIN`, `BVLS_ACCESS__RW`, `BVLS_ACCESS__RO`, `BVLS_ACCESS__R`, `ROLE_PRISONER_SCHEDULES__RO`). For outbound calls the service uses a single system client (`SYSTEM_CLIENT_ID` / `SYSTEM_CLIENT_SECRET`) with the OAuth2 `client_credentials` grant, registered once per downstream API in `src/main/resources/application.yml`.

## Container view

There is one deployable: a Spring Boot container image (`ghcr.io/ministryofjustice/hmpps-book-a-video-link-api`, port 8080, 4 replicas by default). Alongside it Helm deploys five Kubernetes CronJobs (`helm_deploy/hmpps-book-a-video-link-api/templates/*-cronjob.yaml`). The CronJobs run no application code of their own: they `curl -XPOST http://hmpps-book-a-video-link-api/job-admin/run/<JOB_TYPE>` using the `hmpps-devops-tools` image. The ingress denies `/job-admin/`, `/utility/` and `/queue-admin/retry-all-dlqs` from outside the cluster.

## Component view

Package root: `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsbookavideolinkapi/`.

| Package | Responsibility |
|---|---|
| `resource/` | REST controllers, `@PreAuthorize` role checks, OpenAPI annotations. See [interfaces](interfaces.md). |
| `facade/` | `BookingFacade`, `EmailFacade`: the transaction boundary for bookings, see below. |
| `service/` | Business logic: create/amend/cancel court and probation bookings, availability, schedules, contacts, CSV extracts. |
| `service/locations/availability/` | Finds free rooms and alternative times, combining local bookings with Activities & Appointments data. See [availability](components/availability.md). |
| `service/events/` | Inbound SQS listener, per-event handlers, outbound SNS publisher. See [events](components/events.md). |
| `service/emails/` | GOV.UK Notify emails for court, probation and administration. |
| `service/jobs/` | Five scheduled job implementations triggered through `JobController`. |
| `service/sar/` | Subject access request support (`SubjectAccessRequestService`). |
| `client/` | WebClient wrappers for downstream APIs; models are generated from `openapi-specs/*.json`. |
| `entity/`, `repository/` | JPA entities and Spring Data repositories. See [data model](data-model.md). |
| `model/` | API request/response DTOs. |
| `config/` | Security, WebClient, cache, email, feature switches, OpenAPI, telemetry. |
| `health/` | Ping health check and info contributors. |

## Key design decisions

- **Facade commits before side effects.** `BookingFacade` states in its KDoc that it exists so booking transactions are fully committed before events, emails and telemetry are sent; it must be the start of any transaction and not be called inside one. `PrisonerReleasedEventHandler` uses a `TransactionHandler` for the same reason.
- **Events from own bookings drive downstream sync.** Booking events (`book-a-video-link.video-booking.*`, `book-a-video-link.appointment.created`) are published to the HMPPS domain events topic and the service also subscribes to them on its own queue `bvls`, where handlers create or cancel appointments in Activities & Appointments (`ManageExternalAppointmentsService`). Errors are rethrown so the SQS listener retries and eventually dead-letters.
- **Prison users bypass the availability check.** `BookingFacade.create` and `amend` only require `availabilityService.isAvailable(...)` when the user is not a `PrisonUser`.
- **Service-user cancellations.** Cancellations from `ServiceUser` (the system, e.g. transfer or release) are handled by dedicated facade methods; the plain `cancel` path with a `ServiceUser` deliberately raises no event.
- **Generated client models.** Gradle tasks `buildLocationsInsidePrisonApiModel`, `buildActivitiesAppointmentsApiModel`, `buildManageUsersApiModel`, `buildOfficialVisitsApiModel` generate Kotlin models from checked-in OpenAPI specs and compilation depends on them (`build.gradle.kts`).
- **Reference data in migrations.** Courts, probation teams and prisons enabled for the service are changed through Flyway migrations, with environment-specific folders (`common`, `dev`, `prod`).
- **Feature switches** via `FeatureSwitches` read `feature.probation.only.prisons` and `feature.court.only.prisons` properties (fed by the `feature-toggles` secret).
- **Runtime:** JDK 25 toolchain, WebFlux client with Spring MVC server controllers (springdoc `webmvc` artifacts), JPA with `open-in-view: false` and `ddl-auto: none`.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/...` | Application code (above). |
| `src/main/resources/migrations/{common,dev,prod}` | Flyway SQL; `R__v_*.sql` are repeatable view definitions. |
| `src/main/resources/application*.yml` | Profile configuration. |
| `openapi-specs/` | OpenAPI specs of downstream APIs used for model generation. |
| `helm_deploy/` | Helm chart, per-environment values, CronJob templates. |
| `src/test/` | Unit and `*.integration.*` tests (Testcontainers, WireMock, LocalStack). |
| `.github/workflows/` | CI/CD and security scans. See [development](development.md). |
