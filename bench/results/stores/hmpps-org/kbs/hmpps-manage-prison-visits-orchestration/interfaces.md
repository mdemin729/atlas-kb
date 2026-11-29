---
title: Interfaces
summary: REST endpoints the orchestration service exposes, plus the upstream APIs, SQS queues, SNS topic, auth and configuration it consumes.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/controller
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/client
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/config/WebClientConfiguration.kt
  - src/main/resources/application.yml
  - src/main/resources/application-dev.yml
  - helm_deploy/hmpps-manage-prison-visits-orchestration/values.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "POST /visits/application/slot/reserve"
  - kind: http-endpoint
    name: "PUT /visits/application/{reference}/slot/change"
  - kind: http-endpoint
    name: "PUT /visits/application/{bookingReference}/change"
  - kind: http-endpoint
    name: "PUT /visits/{applicationReference}/book"
  - kind: http-endpoint
    name: "PUT /visits/{applicationReference}/update"
  - kind: http-endpoint
    name: "PUT /visits/{reference}/cancel"
  - kind: http-endpoint
    name: "GET /visits/{reference}"
  - kind: http-endpoint
    name: "GET /visits/{reference}/detailed"
  - kind: http-endpoint
    name: "GET /visits/search"
  - kind: http-endpoint
    name: "GET /visits/search/future/{prisonerId}"
  - kind: http-endpoint
    name: "GET /visits/external-system/{clientReference}"
  - kind: http-endpoint
    name: "GET /visits/notification/{prisonCode}/count"
  - kind: http-endpoint
    name: "GET /visits/notification/{prisonCode}/visits"
  - kind: http-endpoint
    name: "PUT /visits/notification/visit/{reference}/ignore"
  - kind: http-endpoint
    name: "GET /visits/requests/{prisonCode}"
  - kind: http-endpoint
    name: "GET /visits/requests/{prisonCode}/count"
  - kind: http-endpoint
    name: "PUT /visits/requests/{reference}/approve"
  - kind: http-endpoint
    name: "PUT /visits/requests/{reference}/reject"
  - kind: http-endpoint
    name: "GET /visit-sessions"
  - kind: http-endpoint
    name: "GET /visit-sessions/available"
  - kind: http-endpoint
    name: "GET /visit-sessions/public/available"
  - kind: http-endpoint
    name: "GET /visit-sessions/capacity"
  - kind: http-endpoint
    name: "GET /visit-sessions/session"
  - kind: http-endpoint
    name: "GET /visit-sessions/schedule"
  - kind: http-endpoint
    name: "GET /visit-sessions-and-schedule"
  - kind: http-endpoint
    name: "GET /prisoner/{prisonId}/{prisonerId}/profile"
  - kind: http-endpoint
    name: "GET /config/prisons/prison/{prisonCode}"
  - kind: http-endpoint
    name: "PUT /config/prisons/prison/{prisonCode}"
  - kind: http-endpoint
    name: "GET /config/prisons/user-type/{type}/supported"
  - kind: http-endpoint
    name: "PUT /config/prisons/prison/{prisonCode}/exclude-date/add"
  - kind: http-endpoint
    name: "PUT /config/prisons/prison/{prisonCode}/exclude-date/remove"
  - kind: http-endpoint
    name: "PUT /config/sessions/session/{sessionTemplateReference}/exclude-date/add"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/prisoners/{prisonerId}/visit-orders/balance"
  - kind: http-endpoint
    name: "PUT /prison/{prisonId}/prisoners/{prisonerId}/visit-orders/balance"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/prisoners/{prisonerId}/visit-orders/history"
  - kind: http-endpoint
    name: "POST /prison/{prisonId}/visit-passes"
  - kind: http-endpoint
    name: "POST /prison/{prisonId}/visit-passes/visit/{visitReference}"
  - kind: http-endpoint
    name: "GET /public/booker/{bookerReference}/permitted/prisoners"
  - kind: http-endpoint
    name: "GET /public/booker/{bookerReference}/visits/booked/future"
  - kind: http-endpoint
    name: "PUT /public/booker/register/auth"
  - kind: http-endpoint
    name: "POST /public/booker/search"
  - kind: http-endpoint
    name: "GET /visitor-requests/{requestReference}"
  - kind: http-endpoint
    name: "PUT /visitor-requests/{requestReference}/approve"
  - kind: http-endpoint
    name: "PUT /visitor-requests/{requestReference}/reject"
  - kind: http-endpoint
    name: "GET /prison/{prisonCode}/visitor-requests"
consumes:
  - kind: service
    name: "visit-scheduler"
    note: Main upstream; visits, sessions, applications, notifications, prison config
  - kind: service
    name: "prison-api"
  - kind: service
    name: "prisoner-search"
  - kind: service
    name: "prisoner-contact-registry"
  - kind: service
    name: "prison-register"
  - kind: service
    name: "hmpps-prison-visit-booker-registry"
    note: Booker, permitted prisoners/visitors and visitor requests
  - kind: service
    name: "hmpps-visit-allocation-api"
    note: Visit order balance and history
  - kind: service
    name: "alerts-api"
  - kind: service
    name: "incentives-api"
  - kind: service
    name: "manage-users-api"
  - kind: service
    name: "hmpps-auth"
    note: JWKS validation and client_credentials token endpoint
  - kind: service
    name: "www.gov.uk"
    note: Bank holidays
  - kind: topic
    name: "domainevents"
    note: SNS topic subscribed by prisonvisitsevents queue
  - kind: topic
    name: "prisonvisitsevents"
    note: SQS queue, domain events
  - kind: topic
    name: "prisonvisitswriteevents"
    note: SQS queue, VisitCreated/VisitUpdated/VisitCancelled from external systems
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
---
# Interfaces

Evidence paths are under `src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/` unless noted. The `provides` list in the frontmatter is a selection; the full set of routes is the controllers. Swagger UI/`/v3/api-docs` are enabled only with the `dev` profile (`springdoc` in `application-dev.yml`).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `/visits/application/**` (POST slot/reserve, PUT `{reference}/slot/change`, PUT `{bookingReference}/change`) | Reserve/change a visit application slot. Roles `VISIT_SCHEDULER`, `VSIP_ORCHESTRATION_SERVICE` | `controller/OrchestrationApplicationsController.kt` |
| http-endpoint | `/visits/**` (book, update, cancel, get, detailed, search, search/future, session-template, external-system lookup) | Visit lifecycle and queries; `book`/`update`/`cancel` are PUT | `controller/OrchestrationVisitsController.kt` |
| http-endpoint | `/public/booker/{bookerReference}/visits/{booked/future,booked/past,cancelled}` | Public booker visit lists (served from visit-scheduler data) | `controller/OrchestrationVisitsController.kt` |
| http-endpoint | `/visits/notification/**` | Notification counts, flagged future visits, ignore a notification | `controller/OrchestrationVisitNotificationController.kt` |
| http-endpoint | `/visits/requests/**` | Visit request listing, count, approve, reject | `controller/OrchestrationVisitRequestsController.kt` |
| http-endpoint | `/visit-sessions/**`, `/visit-sessions-and-schedule` | Available sessions (incl. `public/available`, `available/restriction`), capacity, schedule (all GET) | `controller/OrchestrationSessionsController.kt` |
| http-endpoint | `/prisoner/{prisonId}/{prisonerId}/profile` | Aggregated prisoner profile (GET) | `controller/PrisonerProfileController.kt` |
| http-endpoint | `/config/prisons/**`, `/v2/prisons/{prisonCode}/config/exclude-dates/future` | Prison config and prison exclude dates (add/remove PUT, past/future/isExcluded GET) | `controller/OrchestrationPrisonsConfigController.kt`, `controller/OrchestrationPrisonsExcludeDateController.kt` |
| http-endpoint | `/config/sessions/session/{sessionTemplateReference}/exclude-date/**` | Session template exclude dates | `controller/OrchestrationSessionsExcludeDateController.kt` |
| http-endpoint | `/prison/{prisonId}/prisoners/{prisonerId}/visit-orders/{balance,history}` | Visit order balance (GET, PUT) and history | `controller/VisitOrdersController.kt` |
| http-endpoint | `/prison/{prisonId}/visit-passes[/visit/{visitReference}]` | Visit passes (POST) | `controller/VisitPassesController.kt` |
| http-endpoint | `/public/booker/**` | Booker auth registration, search, details, permitted prisoners/visitors, register/validate prisoner, unlink visitor, audit, social contacts, visitor requests | `controller/PublicBookerController.kt` |
| http-endpoint | `/visitor-requests/{requestReference}[/approve\|/reject]`, `/prison/{prisonCode}/visitor-requests[/count]` | Staff review of visitor requests | `controller/PublicBookerController.kt` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at base path `/` | `src/main/resources/application.yml` |

No topics are published and no data stores are owned by this service (no producer code was found; not determined beyond the surveyed sources).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `visit-scheduler` | Base URL `visit-scheduler.api.url`; visits, applications (`/visits/application`), sessions, public booker visits, notifications, external-system visits | `client/VisitSchedulerClient.kt`, `client/VisitSchedulerApplicationsClient.kt` |
| service | `prison-api` | `prison.api.url` | `client/PrisonApiClient.kt` |
| service | `prisoner-search` | `prisoner.search.url` | `client/PrisonerSearchClient.kt` |
| service | `prisoner-contact-registry` | `prisoner-contact.registry.url`; contacts and restrictions | `client/PrisonerContactRegistryClient.kt` |
| service | `prison-register` | `prison-register.api.url` | `client/PrisonRegisterClient.kt` |
| service | `hmpps-prison-visit-booker-registry` | `prison-visit-booker-registry.api.url`; `/public/booker`, `/visitor-requests`, audit history | `client/PrisonVisitBookerRegistryClient.kt`, `client/BookerAuditHistoryClient.kt`, `client/BookerPrisonerInfoClient.kt` |
| service | `hmpps-visit-allocation-api` | `visit-allocation.api.url`; `/visits/allocation/prisoner/{prisonerId}/visit-order-history`, balances | `client/VisitAllocationApiClient.kt` |
| service | `alerts-api` | `alerts.api.url` | `client/AlertsApiClient.kt` |
| service | `incentives-api` | `incentives.api.url` | `client/IncentivesApiClient.kt` |
| service | `manage-users-api` | `manage-users.api.url`; user details | `client/ManageUsersApiClient.kt` |
| service | `hmpps-auth` | `hmpps.auth.url`: `/.well-known/jwks.json`, `/oauth/token` | `src/main/resources/application.yml` |
| service | `www.gov.uk` | `gov-uk.api.url`; bank holidays, cached as `bank-holidays`, evicted by cron `0 0 0 */7 * ?` | `client/GovUKHolidayClient.kt`, `config/CacheNames.kt` |
| topic | `domainevents` | SNS topic (secret `hmpps-domain-events-topic`, `HMPPS_SQS_TOPICS_DOMAINEVENTS_ARN`) | `helm_deploy/.../values.yaml`, `src/main/resources/application-dev.yml` |
| topic | `prisonvisitsevents` | SQS queue + DLQ; domain events listed in [Event processing](components/event-processing.md) | `service/DomainEventListenerService.kt:32` |
| topic | `prisonvisitswriteevents` | SQS queue + DLQ; `VisitCreated`/`VisitUpdated`/`VisitCancelled` | `service/VisitFromExternalSystemEventListenerService.kt:26` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | Auth, WebClient helpers | `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | SQS/SNS config | `build.gradle.kts` |
| other | Config/secrets (names only) | `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `HMPPS_SQS_*`, `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` | `helm_deploy/hmpps-manage-prison-visits-orchestration/values.yaml` |

Service names above are derived from config keys and dev hostnames (e.g. `hmpps-prison-visit-booker-registry-dev.prison.service.justice.gov.uk`); they may differ from other repositories' naming.
