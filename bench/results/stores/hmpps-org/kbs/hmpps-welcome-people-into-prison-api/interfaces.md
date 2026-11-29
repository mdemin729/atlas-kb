---
title: Interfaces
summary: REST endpoints this API exposes (arrivals, transfers, body scans, DPR report) and the upstream APIs, database and secrets it consumes.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/resources
  - src/main/kotlin/uk/gov/justice/digital/hmpps/bodyscan/resources
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/model/prison/PrisonApiClient.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/config/WebClientConfiguration.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-welcome-people-into-prison-api/values.yaml
  - helm_deploy/values-prod.yaml
provides:
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/arrivals"
  - kind: http-endpoint
    name: "GET /arrivals/{arrivalId}"
  - kind: http-endpoint
    name: "POST /arrivals/{arrivalId}/confirm"
  - kind: http-endpoint
    name: "POST /unexpected-arrivals/confirm"
  - kind: http-endpoint
    name: "POST /court-returns/{arrivalId}/confirm"
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/recent-arrivals"
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/transfers"
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/transfers/{prisonNumber}"
  - kind: http-endpoint
    name: "POST /transfers/{prisonNumber}/confirm"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/temporary-absences"
  - kind: http-endpoint
    name: "GET /temporary-absences/{prisonNumber}"
  - kind: http-endpoint
    name: "POST /temporary-absences/{prisonNumber}/confirm"
  - kind: http-endpoint
    name: "POST /match-prisoners"
  - kind: http-endpoint
    name: "GET /prison/{prisonId}"
  - kind: http-endpoint
    name: "GET /prison/users/me/caseLoads"
  - kind: http-endpoint
    name: "GET /prisoners/{prisonNumber}"
  - kind: http-endpoint
    name: "GET /prisoners/{prisonNumber}/image"
  - kind: http-endpoint
    name: "GET /imprisonment-statuses"
  - kind: http-endpoint
    name: "GET /events"
  - kind: http-endpoint
    name: "GET /body-scans/prisoners/{prisonNumber}"
  - kind: http-endpoint
    name: "POST /body-scans/prisoners/{prisonNumber}"
  - kind: http-endpoint
    name: "POST /body-scans/prisoners"
  - kind: http-endpoint
    name: "GET /definitions/transactions/arrivals"
    note: Provided by hmpps-digital-prison-reporting-lib
  - kind: http-endpoint
    name: "GET /reports/transactions/arrivals"
    note: Provided by hmpps-digital-prison-reporting-lib
  - kind: datastore
    name: "confirmed_arrival"
    note: PostgreSQL table; read by the DPR report
consumes:
  - kind: service
    name: "prison-api"
    note: PRISON_ENDPOINT_URL
  - kind: service
    name: "prisoner-search"
    note: PRISONER_SEARCH_ENDPOINT_URL
  - kind: service
    name: "prison-register"
    note: PRISON_REGISTER_ENDPOINT_URL
  - kind: service
    name: "manage-users-api"
    note: MANAGE_USERS_ENDPOINT_URL
  - kind: service
    name: "hmpps-auth"
    note: OAUTH_ENDPOINT_URL (JWKS and token endpoint)
  - kind: service
    name: "BASM API"
    note: Book a Secure Move, BASM_ENDPOINT_URL
  - kind: datastore
    name: "hmpps-welcome-people-into-prison-api-db"
    note: PostgreSQL (RDS); name from DATABASE_NAME, local dev name shown
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-digital-prison-reporting-lib"
---

# Interfaces

All endpoints require an HMPPS Auth JWT except `/health/**`, `/info`, `/ping` and swagger/api-docs (`ResourceServerConfiguration.kt`). Swagger UI is at `/swagger-ui.html`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /prisons/{prisonId}/arrivals` | Expected arrivals from BASM for a day, minus already-confirmed, with prisoner-search matches. `ROLE_VIEW_ARRIVALS` | `welcometoprison/resources/ArrivalsResource.kt:83` |
| http-endpoint | `GET /arrivals/{arrivalId}` | One expected arrival. `ROLE_VIEW_ARRIVALS` | `ArrivalsResource.kt:134` |
| http-endpoint | `POST /arrivals/{arrivalId}/confirm` | Confirm arrival (new/recall/new booking). Needs `ROLE_BOOKING_CREATE`, `ROLE_TRANSFER_PRISONER`, scope `write` | `ArrivalsResource.kt:185` |
| http-endpoint | `POST /unexpected-arrivals/confirm` | Same, without a BASM arrival | `UnexpectedArrivalsResource.kt:31` |
| http-endpoint | `POST /court-returns/{arrivalId}/confirm` | Return from court. Same roles | `CourtReturnsResource.kt:75` |
| http-endpoint | `GET /prisons/{prisonId}/recent-arrivals` | Recent arrivals via prison-api movements | `RecentArrivalsResource.kt:74` |
| http-endpoint | `GET /prisons/{prisonId}/transfers` | Transfers en route | `TransfersResource.kt:79` |
| http-endpoint | `GET /prisons/{prisonId}/transfers/{prisonNumber}` | One transfer with main offence | `TransfersResource.kt:133` |
| http-endpoint | `POST /transfers/{prisonNumber}/confirm` | Confirm transfer in. `ROLE_TRANSFER_PRISONER`, scope `write` | `TransfersResource.kt:189` |
| http-endpoint | `GET /prison/{prisonId}/temporary-absences` | Temporary absences for an agency | `TemporaryAbsencesResource.kt:75` |
| http-endpoint | `GET /temporary-absences/{prisonNumber}` | One temporary absence | `TemporaryAbsencesResource.kt:130` |
| http-endpoint | `POST /temporary-absences/{prisonNumber}/confirm` | Confirm return from temporary absence | `TemporaryAbsencesResource.kt:183` |
| http-endpoint | `POST /match-prisoners` | Potential prisoner matches | `MatchPrisonersResource.kt:71` |
| http-endpoint | `GET /prison/{prisonId}` | Prison name (prison-register) | `PrisonResource.kt:124` |
| http-endpoint | `GET /prison/users/me/caseLoads` | Caller's caseloads | `PrisonResource.kt:167` |
| http-endpoint | `GET /prisoners/{prisonNumber}` | Prisoner details; roles `VIEW_ARRIVALS` or `GLOBAL_SEARCH` or `PRISONER_SEARCH` | `PrisonResource.kt:219` |
| http-endpoint | `GET /prisoners/{prisonNumber}/image` | Prisoner photo bytes | `PrisonResource.kt:72` |
| http-endpoint | `GET /imprisonment-statuses` | Valid imprisonment status / movement reason combinations | `ImprisonmentReasonsResource.kt:63` |
| http-endpoint | `GET /events` | CSV of confirmed arrivals (`text/csv`) | `EventsCsvResource.kt:29` |
| http-endpoint | `GET /body-scans/prisoners/{prisonNumber}` | Body scan limit status for one prisoner. `ROLE_MAINTAIN_HEALTH_PROBLEMS` | `bodyscan/resources/LimitStatusResource.kt:69` |
| http-endpoint | `POST /body-scans/prisoners` | Limit status for a list of prisoners | `LimitStatusResource.kt:114` |
| http-endpoint | `POST /body-scans/prisoners/{prisonNumber}` | Record a body scan | `CreateBodyScanResource.kt:67` |
| http-endpoint | `GET /definitions/transactions/arrivals`, `GET /reports/transactions/arrivals` | DPR report endpoints, from the library; definition in `arrivals-report.json` (README) | `README.md`, `application.yml` (`dpr.lib`) |
| datastore | `confirmed_arrival` | Owned table; DPR report queries it | `db/migration/common/V1_1__confirmed-arrival.sql` |
| other | App Insights events `Arrival`, `BodyScan`, `PrisonApiClientError` | Custom telemetry | `ArrivalListener.kt`, `CreateBodyScanService.kt`, `PrisonApiClient.kt` |

No messaging topics are published or consumed (none found in the repository).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `prison-api` | Calls `/api/offenders`, `/api/offenders/{no}/booking`, `/recall`, `/transfer-in`, `/temporary-absence-arrival`, `/court-transfer-in`, `/api/movements/...`, `/api/bookings/...` (image, mainOffence, personal-care-needs), `/api/agencies/{id}`, `/api/users/me/caseLoads`. Uses caller's token | `PrisonApiClient.kt`, `BodyScanPrisonApiClient.kt` |
| service | `prisoner-search` | `POST /prisoner-search/possible-matches`, `POST /prisoner-search/prisoner-numbers`. Caller's token | `PrisonerSearchApiClient.kt` |
| service | `prison-register` | `GET /prisons/id/{prisonId}`, unauthenticated client | `PrisonRegisterClient.kt` |
| service | `BASM API` | JSON:API `/api/reference/locations`, `/api/moves`, `/api/moves/{id}`; own OAuth client (`basm-api`); health `/ping` | `BasmClient.kt`, `application.yml` |
| service | `manage-users-api` | Used by DPR lib (`dpr.lib.manage-users.host`) and health | `application.yml`, `WebClientConfiguration.kt` |
| service | `hmpps-auth` | JWKS at `/.well-known/jwks.json`, token at `/oauth/token` | `application.yml` |
| datastore | PostgreSQL | Schema equal to `database.name`; Flyway migrations | `application.yml` |
| config | Secrets (names only) | `BASM_CLIENT_CLIENT_ID/SECRET`, `WELCOME_PEOPLE_INTO_PRISON_API_CLIENT_ID/SECRET`, `APPINSIGHTS_INSTRUMENTATIONKEY`, `SPRING_DATASOURCE_USERNAME/PASSWORD`, `DATABASE_NAME`, `DATABASE_ENDPOINT` | `helm_deploy/hmpps-welcome-people-into-prison-api/values.yaml` |
| config | Endpoint URLs | `OAUTH_ENDPOINT_URL`, `PRISON_ENDPOINT_URL`, `BASM_ENDPOINT_URL`, `PRISONER_SEARCH_ENDPOINT_URL`, `PRISON_REGISTER_ENDPOINT_URL`, `MANAGE_USERS_ENDPOINT_URL` | `helm_deploy/values-prod.yaml` |
| package | `hmpps-kotlin-spring-boot-starter`, `hmpps-digital-prison-reporting-lib` | HMPPS group `uk.gov.justice.service.hmpps` | `build.gradle.kts` |
