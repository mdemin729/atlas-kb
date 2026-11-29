---
title: Interfaces
summary: HTTP routes the UI serves and the APIs, Redis, SQS and auth services it consumes, with configuration names and evidence.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /ping"
    note: Liveness/readiness probe
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /info"
  - kind: service
    name: "hmpps-book-a-video-link-ui"
    note: Web UI at book-a-video-link.prison.service.justice.gov.uk (prod); image ghcr.io/ministryofjustice/hmpps-book-a-video-link-ui
consumes:
  - kind: service
    name: "Book A Video Link API"
    note: Env BOOK_A_VIDEO_LINK_API_URL
  - kind: service
    name: "Prisoner Offender Search API"
    note: Env PRISONER_SEARCH_API_URL
  - kind: service
    name: "Manage Users API"
    note: Env MANAGE_USERS_API_URL
  - kind: service
    name: "HMPPS Auth"
    note: Env HMPPS_AUTH_URL; OAuth2 sign-in and client credentials
  - kind: service
    name: "Token Verification API"
    note: Env TOKEN_VERIFICATION_API_URL
  - kind: http-endpoint
    name: "POST /oauth/token"
    note: HMPPS Auth client_credentials grant
  - kind: http-endpoint
    name: "GET /users/me"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/groups"
  - kind: http-endpoint
    name: "POST /availability"
  - kind: http-endpoint
    name: "POST /video-link-booking"
  - kind: http-endpoint
    name: "POST /video-link-booking/request"
  - kind: http-endpoint
    name: "GET /video-link-booking/id/{id}"
  - kind: http-endpoint
    name: "PUT /video-link-booking/id/{id}"
  - kind: http-endpoint
    name: "DELETE /video-link-booking/id/{id}"
  - kind: http-endpoint
    name: "POST /availability/by-time-slot"
  - kind: http-endpoint
    name: "POST /availability/by-date-and-time"
  - kind: http-endpoint
    name: "GET /courts"
  - kind: http-endpoint
    name: "GET /courts/user-preferences"
  - kind: http-endpoint
    name: "POST /courts/user-preferences/set"
  - kind: http-endpoint
    name: "GET /probation-teams"
  - kind: http-endpoint
    name: "GET /probation-teams/user-preferences"
  - kind: http-endpoint
    name: "POST /probation-teams/user-preferences/set"
  - kind: http-endpoint
    name: "PUT /probation-teams/user-preferences/delius-migrate"
  - kind: http-endpoint
    name: "GET /prisons/list"
  - kind: http-endpoint
    name: "GET /prisons/{prisonCode}"
  - kind: http-endpoint
    name: "GET /prisons/{prisonCode}/locations"
  - kind: http-endpoint
    name: "GET /reference-codes/group/{groupCode}"
  - kind: http-endpoint
    name: "GET /schedule/{agencyType}/{agencyCode}"
  - kind: http-endpoint
    name: "POST /schedule/courts"
  - kind: http-endpoint
    name: "POST /schedule/courts/paginated"
  - kind: http-endpoint
    name: "POST /schedule/probation-teams"
  - kind: http-endpoint
    name: "POST /schedule/probation-teams/paginated"
  - kind: http-endpoint
    name: "GET /download-csv/court-data-by-hearing-date"
  - kind: http-endpoint
    name: "GET /download-csv/court-data-by-booking-date"
  - kind: http-endpoint
    name: "GET /download-csv/probation-data-by-meeting-date"
  - kind: http-endpoint
    name: "GET /download-csv/probation-data-by-booking-date"
  - kind: http-endpoint
    name: "GET /download-csv/prison-room-configuration-data"
  - kind: http-endpoint
    name: "GET /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "POST /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "PUT /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "DELETE /room-admin/{dpsLocationId}"
  - kind: http-endpoint
    name: "POST /room-admin/{dpsLocationId}/schedule"
  - kind: http-endpoint
    name: "PUT /room-admin/{dpsLocationId}/schedule/{scheduleId}"
  - kind: http-endpoint
    name: "DELETE /room-admin/{dpsLocationId}/schedule/{scheduleId}"
  - kind: http-endpoint
    name: "PUT /prison-admin/{prisonCode}"
  - kind: http-endpoint
    name: "GET /prisoner/{prisonerNumber}"
  - kind: http-endpoint
    name: "POST /prisoner-search/prisoner-numbers"
  - kind: http-endpoint
    name: "POST /attribute-search"
  - kind: datastore
    name: "Redis"
    note: Session store and system-token cache (elasticache-redis secret)
  - kind: topic
    name: "hmpps audit SQS queue"
    note: Via @ministryofjustice/hmpps-audit-client; env AUDIT_SQS_QUEUE_URL
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
  - kind: package
    name: "express"
  - kind: package
    name: "passport-oauth2"
  - kind: package
    name: "applicationinsights"
---

# Interfaces

The UI is a browser-facing app; it exposes no JSON API of its own. The page routes are described in [Journeys](components/journeys.md). Paths under "Consumes" are on the named downstream service, taken from `server/data/*ApiClient.ts`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /ping`, `/health`, `/info` | Probes and build info via `hmpps-monitoring`; health aggregates each configured API's `/health/ping` | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /sign-in`, `/sign-in/callback`, `/sign-out`, `/account-details`, `/autherror` | OAuth2 sign-in against HMPPS Auth | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `/court/*`, `/probation/*`, `/admin/*`, `/` | HTML pages; roles `ROLE_VIDEO_LINK_COURT_USER`, `ROLE_BVLS_PROBATION`, `ROLE_BVLS_ADMIN` | `server/routes/index.ts`, `server/app.ts` |
| service | `hmpps-book-a-video-link-ui` | Deployed web app, image `ghcr.io/ministryofjustice/hmpps-book-a-video-link-ui`, port 3000 | `helm_deploy/hmpps-book-a-video-link-ui/values.yaml` |

No published packages, topics or scheduled jobs.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Book A Video Link API | Main backend: bookings, availability, courts, probation teams, prisons, schedules, room admin, CSV downloads. Timeout default 30s | `server/data/bookAVideoLinkApiClient.ts`, `server/config.ts` |
| service | Prisoner Offender Search API | `GET /prisoner/{n}`, `POST /prisoner-search/prisoner-numbers`, `POST /attribute-search` | `server/data/prisonerOffenderSearchApiClient.ts` |
| service | Manage Users API | `GET /users/me` (user token), `GET /externalusers/{userId}/groups` | `server/data/manageUsersApiClient.ts` |
| service | HMPPS Auth | Authorization-code sign-in; `POST /oauth/token` client_credentials with `username`; `/sign-out`, `/account-details` | `server/data/restClient.ts`, `server/middleware/setUpAuthentication.ts` |
| service | Token Verification API | Optional (`TOKEN_VERIFICATION_ENABLED`, true when deployed) | `server/data/tokenVerification.ts`, `server/config.ts` |
| datastore | Redis | Sessions (`connect-redis`) and token cache when `REDIS_ENABLED` | `server/middleware/setUpWebSession.ts`, `server/data/tokenStore/redisTokenStore.ts` |
| topic | HMPPS audit SQS queue | Page-view audit events when `AUDIT_ENABLED`; region eu-west-2 | `server/services/index.ts`, `server/config.ts` |
| service | Azure Application Insights | Telemetry and click analytics; `APPLICATIONINSIGHTS_CONNECTION_STRING` | `server/utils/azureAppInsights.ts` |
| other | Configuration / secrets (names) | `API_CLIENT_ID`, `API_CLIENT_SECRET`, `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `SESSION_SECRET`, `REDIS_AUTH_TOKEN` | `helm_deploy/hmpps-book-a-video-link-ui/values.yaml` |

The Book A Video Link API paths in the frontmatter list are the full set used by the client; the others are listed only for reference by matching with the API repository.
