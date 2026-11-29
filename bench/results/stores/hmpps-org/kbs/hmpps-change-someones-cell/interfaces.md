---
title: Interfaces
summary: HTTP routes the service exposes and every upstream API, datastore, queue, secret and package it consumes, with endpoint paths and config names.
order: 20
sources:
  - server/routes/index.ts
  - server/routes/cellMoveRouter.ts
  - server/routes/receptionMoveRouter.ts
  - server/routes/changeSomeonesCellRouter.ts
  - server/config.ts
  - server/data
  - helm_deploy/hmpps-change-someones-cell/values.yaml
  - helm_deploy/values-prod.yaml
  - package.json
provides:
  - kind: http-endpoint
    name: "GET /health"
    note: Aggregated upstream health, 503 when any check is DOWN
  - kind: http-endpoint
    name: "GET /ping"
    note: Liveness and readiness probe
  - kind: http-endpoint
    name: "GET /info"
    note: Build and git info
  - kind: http-endpoint
    name: "GET /metrics"
    note: Prometheus metrics on port 3001
  - kind: service
    name: "hmpps-change-someones-cell"
    note: Staff web UI at change-someones-cell.prison.service.justice.gov.uk; container ghcr.io/ministryofjustice/hmpps-change-someones-cell
consumes:
  - kind: service
    name: "hmpps-change-someones-cell-api"
    note: CELL_MOVEMENTS_API_URL
  - kind: http-endpoint
    name: "POST /cell-movements"
  - kind: http-endpoint
    name: "POST /cell-movements/cell-swap"
  - kind: http-endpoint
    name: "GET /cell-movements/reasons"
  - kind: service
    name: "hmpps-auth"
    note: HMPPS_AUTH_URL; OAuth2 sign-in and client credentials
  - kind: http-endpoint
    name: "POST /oauth/token"
  - kind: service
    name: "locations-inside-prison-api"
  - kind: service
    name: "prisoner-search"
  - kind: service
    name: "prison-api"
  - kind: service
    name: "alerts-api"
  - kind: service
    name: "non-associations-api"
  - kind: service
    name: "manage-users-api"
  - kind: service
    name: "prison-register"
  - kind: service
    name: "frontend-components"
  - kind: service
    name: "token-verification-api"
  - kind: topic
    name: "HMPPS Audit SQS queue"
    note: AUDIT_SQS_QUEUE_URL from secret sqs-hmpps-audit-secret
  - kind: datastore
    name: "csc-redis"
    note: Redis for sessions and token cache
  - kind: service
    name: "Google Analytics Measurement Protocol"
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "express"
  - kind: package
    name: "passport-oauth2"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
---

# Interfaces

The service is a browser-facing web app; it publishes no events and has no machine API besides operational endpoints. Almost everything of interest is on the consuming side.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health` | Calls `/health/ping` on hmppsAuth, manageUsersApi, cellMovementsApi, prisonRegisterApi, locationsInsidePrisonApi and (if enabled) tokenVerification | `server/middleware/setUpHealthChecks.ts`, `server/services/healthCheck.ts` |
| http-endpoint | `GET /ping`, `GET /info` | Probes and build info | `server/middleware/setUpHealthChecks.ts`, `helm_deploy/hmpps-change-someones-cell/values.yaml` |
| http-endpoint | `GET /metrics` | Prometheus, port 3001, scraped every 15s | `server/monitoring/metricsApp.ts`, helm `custommetrics` |
| http-endpoint | `GET /app/images/:offenderNo/data` | Proxies prisoner image from prison-api | `server/setupApiRoutes.ts` |
| service | `hmpps-change-someones-cell` | Staff UI pages below; requires `ROLE_CELL_MOVE` | `server/app.ts:48` |

### UI pages (all need `ROLE_CELL_MOVE`)

| Route | Purpose | Evidence |
|---|---|---|
| `GET /` , `/prisoner-search`, `/view-residential-location`, `/temporary-move`, `/recent-cell-moves`, `/recent-cell-moves/history` | Homepage and discovery journeys | `server/routes/changeSomeonesCellRouter.ts` |
| `/prisoner/:offenderNo/cell-move/` `search-for-cell`, `select-cell`, `consider-risks` (GET/POST), `confirm-cell-move` (GET/POST), `confirmation`, `space-created`, `cell-not-available`, `prisoner-details`, `cell-sharing-risk-assessment-details`, `non-associations` | Cell move journey | `server/routes/cellMoveRouter.ts` |
| `/prisoner/:offenderNo/reception-move/` `consider-risks-reception` (GET/POST), `confirm-reception-move` (GET/POST), `confirmation`, `reception-full` | Reception move journey | `server/routes/receptionMoveRouter.ts` |
| `GET /back-to-start` | Reset journey | `server/routes/index.ts` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-change-someones-cell-api` | `POST /cell-movements` (prisonerNumber, toLocationKey, reasonCode, commentText), `POST /cell-movements/cell-swap`, `GET /cell-movements/reasons`; health `/health/ping`. Env `CELL_MOVEMENTS_API_URL` (prod `https://change-someones-cell-api.hmpps.service.justice.gov.uk`) | `server/data/cellMovementsApiClient.ts`, `helm_deploy/values-prod.yaml` |
| service | `hmpps-auth` | `HMPPS_AUTH_URL`; `POST /oauth/token` with `client_credentials` plus `username`; OAuth2 login via passport | `server/data/hmppsAuthClient.ts`, `server/middleware/setUpAuthentication.ts` |
| service | `locations-inside-prison-api` | `GET /locations/prison/{id}/groups`, `/locations/key/{key}`, `/prisoner-locations/key/{key}`, `/location-occupancy/reception/{prisonId}`, `/locations/prison/{id}/group/{group}/location-prefix`, `/location-occupancy/cells-with-capacity/{id}` | `server/data/locationsInsidePrisonApiClient.ts` |
| service | `prisoner-search` | `GET /prisoner/{no}`, `/prisoner-search/prisoner-numbers`, `/prison/{prisonId}/prisoners` | `server/data/prisonerSearchApiClient.ts` |
| service | `prison-api` | `GET /api/bookings/offenderNo/{no}`, `.../image/data`, `/api/offender-assessments/csra/list`, `/api/cell/{agency}/history/{date}`, `/api/bookings/{id}/cell-history` | `server/data/prisonApiClient.ts` |
| service | `alerts-api` | `/search/alerts/prison-numbers` (active alerts for reception list) | `server/data/alertsApiClient.ts` |
| service | `non-associations-api` | `GET /prisoner/{no}/non-associations` | `server/data/nonAssociationsApiClient.ts` |
| service | `manage-users-api` | `/users/me`, `/users/me/roles`, `/users/me/caseloads`, `/users/{username}` | `server/data/manageUsersApiClient.ts` |
| service | `prison-register` | `GET /prisons/id/{prisonId}` | `server/data/prisonRegisterApiClient.ts` |
| service | `frontend-components` | DPS common header/footer, `COMPONENT_API_URL` | `server/data/feComponentsClient.ts` |
| service | `token-verification-api` | Optional token check, `TOKEN_VERIFICATION_ENABLED` | `server/data/tokenVerification.ts` |
| topic | HMPPS Audit SQS queue | Page-view audit events via `AuditServiceFactory.configureFromEnv`; env `AUDIT_ENABLED`, `AUDIT_SQS_REGION`, `AUDIT_SQS_QUEUE_URL`, `AUDIT_SERVICE_NAME` | `server/services/index.ts:30`, helm `sqs-hmpps-audit-secret` |
| datastore | Redis (`csc-redis` secret) | Sessions (`connect-redis`) and system tokens (`TokenStore`); `REDIS_HOST`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED` | `server/data/tokenStore.ts`, `server/config.ts:43` |
| service | Google Analytics | `POST https://www.google-analytics.com/mp/collect`, event `cell_move` | `server/data/googleAnalyticsClient.ts` |
| service | Azure Application Insights | Telemetry and `CELL_MOVE_EVENT` custom event | `server/data/metricsEvent.ts`, `utils/azureAppInsights` |
| other | Required secrets (names only) | `API_CLIENT_ID`, `API_CLIENT_SECRET`, `SYSTEM_CLIENT_ID`, `SYSTEM_CLIENT_SECRET`, `SESSION_SECRET`, `APPINSIGHTS_INSTRUMENTATIONKEY`, `GOOGLE_ANALYTICS_MEASUREMENT_ID`, `GOOGLE_ANALYTICS_MEASUREMENT_API_SECRET` | `helm_deploy/hmpps-change-someones-cell/values.yaml` |
| package | `@ministryofjustice/hmpps-audit-client`, `express`, `passport-oauth2`, `@ministryofjustice/frontend`, `govuk-frontend` | Key runtime libraries (also `nunjucks`, `superagent`, `redis`, `csrf-sync`, `helmet`, `applicationinsights`) | `package.json` |

Auth notes: downstream calls carry the system client token (see [Architecture](architecture.md)); the cell-movements API must therefore accept tokens that include a username. The endpoint responses are not defined in this repository; see the TypeScript interfaces in each client file.
