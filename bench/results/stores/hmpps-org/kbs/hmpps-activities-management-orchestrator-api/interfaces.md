---
title: Interfaces
summary: HTTP endpoints this service exposes (event-review, prison name, prisoner lookup) and the upstream APIs, auth endpoints and configuration it consumes.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/resource/EventReviewController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/resource/PrisonController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/resource/PrisonerController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/client/activitiesapi/api/ActivitiesApiClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/client/prisonapi/api/PrisonApiClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/client/prisonersearchapi/api/PrisonerSearchApiClient.kt
  - src/main/resources/application.yml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /event-review/prison/{prisonCode}"
    note: Event review page enriched with prisoner details; roles ACTIVITY_HUB or ACTIVITY_ADMIN
  - kind: http-endpoint
    name: "GET /prison/{prisonCode}/name"
    note: Prison name; role VIEW_PRISONER_DATA
  - kind: http-endpoint
    name: "GET /prisoner/prisoner-number-by-name"
    note: Prisoner numbers by firstname/lastname; role PRISONER_SEARCH
  - kind: http-endpoint
    name: "POST /prisoner/prisoner-details-by-numbers"
    note: Basic prisoner details for a list of numbers; role PRISONER_SEARCH
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /info"
  - kind: service
    name: "hmpps-activities-management-orchestrator-api"
    note: Deployed at activities-orchestrator-api[-dev|-preprod].prison.service.justice.gov.uk
consumes:
  - kind: service
    name: "hmpps-activities-management-api"
    note: Activities Management API, base URL ACTIVITIES_API_URL
  - kind: http-endpoint
    name: "GET /event-review/v2/prison/{prisonCode}"
    note: On Activities Management API
  - kind: service
    name: "prisoner-search"
    note: Prisoner Search API, base URL PRISONER_SEARCH_API_URL
  - kind: http-endpoint
    name: "POST /prisoner-search/prisoner-numbers"
  - kind: http-endpoint
    name: "POST /prisoner-search/match-prisoners"
  - kind: service
    name: "prison-api"
    note: Prison API, base URL PRISON_API_URL
  - kind: http-endpoint
    name: "GET /api/agencies/{agencyId}"
  - kind: service
    name: "hmpps-auth"
    note: HMPPS Auth, base URL HMPPS_AUTH_URL
  - kind: http-endpoint
    name: "POST /oauth/token"
    note: client_credentials grant on HMPPS Auth
  - kind: http-endpoint
    name: "GET /.well-known/jwks.json"
    note: JWT signature keys from HMPPS Auth
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

All endpoints require a bearer JWT issued by HMPPS Auth with the listed role. Errors use the starter's `ErrorResponse` (see [Upstream clients](components/upstream-clients.md)).

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /event-review/prison/{prisonCode}` | Query: `date` (required), `prisonerNumbers`, `filterAcknowledged`, `filterEventTypes`, `page`=0, `size`=10, `sortDirection`=ascending. Roles `ACTIVITY_HUB`, `ACTIVITY_ADMIN`. See [Event review](components/event-review.md) | `resource/EventReviewController.kt:27` |
| http-endpoint | `GET /prison/{prisonCode}/name` | Returns `PrisonDetailsDto`; role `VIEW_PRISONER_DATA` | `resource/PrisonController.kt:25` |
| http-endpoint | `GET /prisoner/prisoner-number-by-name` | Query `firstname`, `lastname` (at least one non-blank); returns list of prisoner numbers; role `PRISONER_SEARCH` | `resource/PrisonerController.kt:29` |
| http-endpoint | `POST /prisoner/prisoner-details-by-numbers` | Body `{prisonerNumbers: [...]}`; returns list of `PrisonerBasicDetails`; role `PRISONER_SEARCH` | `resource/PrisonerController.kt:66` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at base path `/`; health shows details | `src/main/resources/application.yml` |
| http-endpoint | Swagger UI `/swagger-ui/index.html` | Enabled in dev via `SPRINGDOC_*` env; `api-docs` disabled by default | `helm_deploy/values-dev.yaml` |
| service | `hmpps-activities-management-orchestrator-api` | Hosts per env in `OpenApiConfiguration.kt` | `config/OpenApiConfiguration.kt:36` |

Notes: `/prisoner/prisoner-number-by-name` uses `hasAnyRole('ROLE_PRISONER_SEARCH')` while the other uses `PRISONER_SEARCH`; both are Spring role checks so the prefix is normalised. No topics, scheduled jobs or CLI are provided.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-activities-management-api` | Env `ACTIVITIES_API_URL`; OAuth registration `activities-management-api` | `config/WebClientConfiguration.kt:38` |
| http-endpoint | `GET /event-review/v2/prison/{prisonCode}` | Params `date`, `prisonerNumbers`, `filterAcknowledged`, `eventCodes`, `page`, `size`, `sortDirection` | `client/activitiesapi/api/ActivitiesApiClient.kt:36` |
| service | `prisoner-search` | Prisoner Search API; env `PRISONER_SEARCH_API_URL`; registration `prisoner-search` | `config/WebClientConfiguration.kt:46` |
| http-endpoint | `POST /prisoner-search/prisoner-numbers` | Batched in chunks of up to 1000 | `client/prisonersearchapi/api/PrisonerSearchApiClient.kt:36` |
| http-endpoint | `POST /prisoner-search/match-prisoners` | Body first/last name, `responseFields=prisonerNumber` | `client/prisonersearchapi/api/PrisonerSearchApiClient.kt:57` |
| service | `prison-api` | Prison API; env `PRISON_API_URL`; registration `prisoner` | `config/WebClientConfiguration.kt:54` |
| http-endpoint | `GET /api/agencies/{agencyId}` | Prison name lookup | `client/prisonapi/api/PrisonApiClient.kt:27` |
| service | `hmpps-auth` | Env `HMPPS_AUTH_URL`; also health-pinged as `hmppsAuth` | `src/main/resources/application.yml`, `health/HealthPingCheck.kt` |
| http-endpoint | `POST /oauth/token` | `client_credentials`, scope `read` | `src/main/resources/application.yml` |
| http-endpoint | `GET /.well-known/jwks.json` | Resource-server key set | `src/main/resources/application.yml` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | v3.1.0 | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | v3.2.0 | `build.gradle.kts` |

Service names above for the upstream APIs are the repository names / client registration names; the exact service identifiers used in a wider system are not stated in this repository other than `hmpps-activities-management-api` (from `README.md`).

Required configuration and secrets (names only): `HMPPS_AUTH_URL`, `ACTIVITIES_API_URL`, `PRISONER_SEARCH_API_URL`, `PRISON_API_URL`, `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `APPLICATIONINSIGHTS_CONNECTION_STRING`. No datastore is used.
