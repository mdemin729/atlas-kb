---
title: Interfaces
summary: HTTP routes the UI serves and every upstream API, store, queue and package it consumes, with config evidence.
order: 15
sources:
  - server/routes/index.ts
  - server/routes/journeys/dailySchedule/index.ts
  - server/routes/journeys/roomAvailability/index.ts
  - server/middleware/setUpHealthChecks.ts
  - server/middleware/setUpAuthentication.ts
  - server/config.ts
  - server/data/index.ts
  - server/services/index.ts
  - package.json
  - helm_deploy/hmpps-video-conference-schedule-ui/values.yaml
provides:
  - kind: http-endpoint
    name: "GET /"
    note: Daily video-conference schedule page
  - kind: http-endpoint
    name: "GET /download-csv"
  - kind: http-endpoint
    name: "GET /movement-slips"
  - kind: http-endpoint
    name: "GET /room-availability"
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
  - kind: http-endpoint
    name: "GET /info"
  - kind: service
    name: "hmpps-video-conference-schedule-ui"
    note: Container image ghcr.io/ministryofjustice/hmpps-video-conference-schedule-ui
consumes:
  - kind: service
    name: "HMPPS Auth"
    note: OAuth2 sign-in and client-credentials tokens
  - kind: service
    name: "Token Verification API"
  - kind: service
    name: "Frontend Components API"
  - kind: service
    name: "Manage Users API"
  - kind: service
    name: "Book A Video Link API"
  - kind: service
    name: "Activities And Appointments API"
  - kind: service
    name: "Locations Inside Prison API"
  - kind: service
    name: "Prison API"
  - kind: service
    name: "Prison Register API"
  - kind: service
    name: "Prisoner Search API"
  - kind: service
    name: "Official Visits API"
  - kind: http-endpoint
    name: "POST /video-events/prison/{prisonId}/list-by-location"
  - kind: http-endpoint
    name: "GET /schedule/prison/{prisonId}"
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}"
  - kind: http-endpoint
    name: "GET /courts"
  - kind: http-endpoint
    name: "GET /probation-teams"
  - kind: http-endpoint
    name: "POST /appointments/{prisonId}/search"
  - kind: http-endpoint
    name: "GET /appointment-categories"
  - kind: http-endpoint
    name: "GET /locations/non-residential/prison/{prisonId}/service/APPOINTMENT"
  - kind: http-endpoint
    name: "GET /locations/prison/{prisonId}/residential-hierarchy"
  - kind: http-endpoint
    name: "POST /prisoner-search/prisoner-numbers"
  - kind: http-endpoint
    name: "GET /prisons/id/{prisonId}"
  - kind: http-endpoint
    name: "GET /users/{username}"
  - kind: http-endpoint
    name: "POST /official-visit/prison/{prisonCode}/find-by-criteria"
  - kind: datastore
    name: "elasticache-redis"
    note: Redis for sessions and tokens
  - kind: topic
    name: "sqs-hmpps-audit-secret"
    note: Audit SQS queue (URL from AUDIT_SQS_QUEUE_URL)
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "@ministryofjustice/hmpps-connect-dps-components"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
  - kind: package
    name: "express"
  - kind: package
    name: "nunjucks"
---
# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /` , `POST /` | Daily schedule; POST stores filters in session | `server/routes/journeys/dailySchedule/index.ts` |
| http-endpoint | `GET /clear-filter` | Clears session filters | `server/routes/journeys/dailySchedule/index.ts` |
| http-endpoint | `GET /select-date`, `POST /select-date` | Date picker | same |
| http-endpoint | `GET /download-csv` | CSV export of schedule | same |
| http-endpoint | `GET /movement-slips` | Printable movement slips | same |
| http-endpoint | `GET /room-availability`, `POST /room-availability` | Daily, weekly or timeline view by feature toggle | `server/routes/journeys/roomAvailability/index.ts` |
| http-endpoint | `GET /health`, `/ping`, `/info` | Unauthenticated; health aggregates every configured API | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /sign-in`, `/sign-in/callback`, `/sign-out`, `/autherror` | OAuth2 login flow | `server/middleware/setUpAuthentication.ts` |
| service | `hmpps-video-conference-schedule-ui` | Deployed to Cloud Platform; image on ghcr.io | `helm_deploy/hmpps-video-conference-schedule-ui/values.yaml` |

No events, CLI, scheduled jobs or published packages.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | HMPPS Auth (`HMPPS_AUTH_URL`) | OAuth2 authorize/token, client credentials | `server/middleware/setUpAuthentication.ts`, `server/config.ts` |
| service | Token Verification API (`TOKEN_VERIFICATION_API_URL`) | Verifies user tokens when enabled | `server/config.ts` |
| service | Frontend Components API (`FRONTEND_COMPONENT_API_URL`) | DPS header/footer | `server/app.ts` |
| service | Manage Users API (`MANAGE_USERS_API_URL`) | `GET /users/{username}` | `server/data/manageUsersApiClient.ts` |
| service | Book A Video Link API (`BOOK_A_VIDEO_LINK_API_URL`) | schedule, courts, probation teams, prison, video events | `server/data/bookAVideoLinkApiClient.ts` |
| service | Activities And Appointments API (`ACTIVITIES_AND_APPOINTMENTS_API_URL`) | appointment search and categories; sends `Caseload-Id` header | `server/data/activitiesAndAppointmentsApiClient.ts` |
| service | Locations Inside Prison API (`LOCATIONS_INSIDE_PRISON_API_URL`) | appointment locations, residential hierarchy | `server/data/locationsInsidePrisonApiClient.ts` |
| service | Prison API (`PRISON_API_URL`) | caseload data via `retrieveCaseLoadData` | `server/app.ts` |
| service | Prison Register API (`PRISON_REGISTER_API_URL`) | `GET /prisons/id/{prisonId}` | `server/data/prisonRegisterApiClient.ts` |
| service | Prisoner Search API (`PRISONER_SEARCH_API_URL`) | prisoners by number | `server/data/prisonerSearchApiClient.ts` |
| service | Official Visits API (`OFFICIAL_VISITS_API_URL`) | video official visits, page size 200 | `server/data/officialVisitsApiClient.ts` |
| datastore | Redis (`REDIS_HOST`, secret `elasticache-redis`) | Sessions and auth tokens | `server/data/index.ts` |
| topic | Audit SQS queue (`AUDIT_SQS_QUEUE_URL`, secret `sqs-hmpps-audit-secret`) | Page-view audit events | `server/config.ts`, `server/services/index.ts` |
| other | Application Insights (`APPLICATIONINSIGHTS_CONNECTION_STRING`) | Telemetry | `server/config.ts` |
| package | `@ministryofjustice/hmpps-*` clients, `express`, `nunjucks`, `govuk-frontend` and others | Runtime libraries | `package.json` |

Secrets (names only): `API_CLIENT_ID`, `API_CLIENT_SECRET`, `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `SESSION_SECRET`, `REDIS_AUTH_TOKEN`.

Upstream paths are those in the client code; the real service names in the Prison/Official-visit UI links (`DPS_URL`, `ACTIVITIES_AND_APPOINTMENTS_URL`, `OFFICIAL_VISITS_URL`) are outbound browser links, not API calls.
