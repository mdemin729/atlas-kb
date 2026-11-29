---
title: Interfaces
summary: HTTP pages the app serves and every upstream API, queue, cache, package and config it consumes, with exact paths and hostnames.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /"
    note: Establishment roll overview for the active caseload
  - kind: http-endpoint
    name: "GET /in-today"
  - kind: http-endpoint
    name: "GET /out-today"
  - kind: http-endpoint
    name: "GET /en-route"
  - kind: http-endpoint
    name: "GET /in-reception"
  - kind: http-endpoint
    name: "GET /no-cell-allocated"
  - kind: http-endpoint
    name: "GET /total-currently-out"
  - kind: http-endpoint
    name: "GET /{livingUnitId}/currently-out"
  - kind: http-endpoint
    name: "GET /overnights"
  - kind: http-endpoint
    name: "GET /wing/{wingId}/landing/{landingId}"
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
  - kind: service
    name: "hmpps-prison-roll-count"
    note: Container image ghcr.io/ministryofjustice/hmpps-prison-roll-count
consumes:
  - kind: service
    name: "hmpps-auth"
    note: OAuth2 sign-in and system tokens (HMPPS_AUTH_URL)
  - kind: service
    name: "prison-api"
    note: PRISON_API_URL
  - kind: service
    name: "locations-inside-prison-api"
    note: LOCATIONS_INSIDE_PRISON_API_URL
  - kind: service
    name: "prisoner-search"
    note: PRISONER_SEARCH_API_URL
  - kind: service
    name: "token-verification-api"
    note: TOKEN_VERIFICATION_API_URL
  - kind: service
    name: "frontend-components"
    note: COMPONENT_API_URL
  - kind: http-endpoint
    name: "GET /prison-configuration/{prisonId}"
  - kind: http-endpoint
    name: "GET /prison/roll-count/{prisonId}"
  - kind: http-endpoint
    name: "GET /prisoner-locations/prison/{prisonId}"
  - kind: http-endpoint
    name: "POST /prisoner-search/prisoner-numbers"
  - kind: http-endpoint
    name: "POST /attribute-search"
  - kind: http-endpoint
    name: "GET /api/prison/roll-count/{prisonId}"
  - kind: http-endpoint
    name: "GET /api/movements/{prisonId}/in/{date}"
  - kind: http-endpoint
    name: "GET /api/movements/{prisonId}/out/{date}"
  - kind: http-endpoint
    name: "POST /api/movements/offenders"
  - kind: http-endpoint
    name: "GET /components"
  - kind: topic
    name: "sqs-hmpps-audit-secret"
    note: Audit SQS queue (AUDIT_SQS_QUEUE_URL / AUDIT_SQS_QUEUE_NAME), written via hmpps-audit-client
  - kind: datastore
    name: "elasticache-redis"
    note: Session store and token cache
  - kind: service
    name: "prisoner-profile"
    note: Link target PRISONER_PROFILE_URL
  - kind: service
    name: "locations-inside-prison"
    note: Link target LOCATIONS_INSIDE_PRISON_URL
  - kind: service
    name: "change-someones-cell"
    note: Link target CHANGE_SOMEONES_CELL_URL
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-connect-dps-components"
  - kind: package
    name: "@ministryofjustice/hmpps-connect-dps-shared-items"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "express"
  - kind: package
    name: "nunjucks"
  - kind: package
    name: "passport-oauth2"
  - kind: package
    name: "redis"
---

# Interfaces

The app is a user-facing web UI; it exposes no JSON API. Service names above are those used in `helm_deploy/values-*.yaml` hostnames and `server/config.ts` keys (`hmppsAuth`, `prisonApi`, `locationsInsidePrisonApi`, `prisonerSearchApi`, `tokenVerification`, `frontendComponents`). Service-level names in the front matter are inferred from the hostnames (e.g. `prison-api.prison.service.justice.gov.uk`).

## Provides

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| http-endpoint | `GET /` | Roll overview; wings, totals, today stats | `server/routes/index.ts:29` |
| http-endpoint | `GET /locations/` | Same view forcing the Locations Inside Prison API | `server/routes/index.ts:30` |
| http-endpoint | `GET /wing/{wingId}/landing/{landingId}` (and `/spur/{spurId}/` variant) | Cell-level roll for a landing; `sort`, `direction` query | `server/routes/index.ts:32` |
| http-endpoint | `GET /in-today` | Arrivals today; `arrivalType`, `sort`, `page` | `server/routes/index.ts:38` |
| http-endpoint | `GET /out-today` | Departures today; `departureType`, `sort`, `page` | `server/routes/index.ts:39` |
| http-endpoint | `GET /en-route` | Prisoners still to arrive | `server/routes/index.ts:40` |
| http-endpoint | `GET /in-reception` | Prisoners in reception | `server/routes/index.ts:41` |
| http-endpoint | `GET /no-cell-allocated` | Prisoners in CSWAP | `server/routes/index.ts:42` |
| http-endpoint | `GET /total-currently-out` | All currently out | `server/routes/index.ts:43` |
| http-endpoint | `GET /{livingUnitId}/currently-out` | Out of a living unit/bed | `server/routes/index.ts:44` |
| http-endpoint | `GET /overnights` | Out overnight (CRT/TAP) | `server/routes/index.ts:45` |
| http-endpoint | `GET /prisonerImage/{prisonerNumber}` | Proxies Prison API image, placeholder on failure | `server/controllers/imageController.ts` |
| http-endpoint | `GET /sign-in`, `/sign-in/callback`, `/sign-out`, `/autherror`, `/account-details` | OAuth2 flow | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `GET /health`, `/info`, `/ping` | Probes; `/health` checks every upstream in `config.apis` | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /set-feature-flag`, `/reset-feature-flags` | Only when `FEATURE_FLIPPER_ENABLED=true` | `server/middleware/setUpFeatureFlags.ts` |
| service | `hmpps-prison-roll-count` | Image `ghcr.io/ministryofjustice/hmpps-prison-roll-count`, port 3000, host `prison-roll-count.hmpps.service.justice.gov.uk` (prod) | `helm_deploy/hmpps-prison-roll-count/values.yaml`, `helm_deploy/values-prod.yaml` |

## Consumes

| Kind | Name | Details | Evidence |
| --- | --- | --- | --- |
| service | HMPPS Auth | `/oauth/authorize`, `/oauth/token`, `/sign-out`, `/account-details`; health `/health/ping` | `server/middleware/setUpAuthentication.ts`, `server/config.ts` |
| service | Token Verification API | Verifies user token per request when `TOKEN_VERIFICATION_ENABLED` | `server/data/tokenVerification.ts` |
| service | Prison API | `GET /api/users/me/caseLoads`, `PUT /api/users/me/activeCaseLoad`, `GET /api/movements/rollcount/{prisonId}/movements`, `.../in-reception`, `GET /api/movements/{prisonId}/in/{date}`, `/out/{date}`, `/enroute`, `GET /api/movements/agency/{prisonId}/currently-out`, `/temporary-absences`, `GET /api/movements/livingUnit/{id}/currently-out`, `POST /api/movements/offenders`, `GET /api/prison/roll-count/{prisonId}` (+ `/cells-only/{locationId}`, `/summary`), `GET /api/bookings/{bookingId}/cell-history`, `GET /api/bookings/offenderNo/{n}/image/data`, `POST /api/users/list`, `GET /api/locations/{id}` | `server/data/prisonApiRestClient.ts` |
| service | Locations Inside Prison API | `GET /locations/{id}`, `/prison/roll-count/{prisonId}`, `/prison/roll-count/{prisonId}/cells-only/{locationId}`, `/prisoner-locations/id/{id}`, `/prisoner-locations/prison/{prisonId}`, `/prison-configuration/{prisonId}` | `server/data/locationsInsidePrisonApiClient.ts` |
| service | Prisoner Search API | `POST /prisoner-search/prisoner-numbers`, `POST /attribute-search?size=2000` (filters on `prisonId`, `cellLocation` CSWAP, `lastMovementTypeCode`, `status`) | `server/data/prisonerSearchClient.ts` |
| service | Frontend Components API | `GET /components?component=header&component=footer`, header `x-user-token` | `server/data/feComponentsClient.ts` |
| topic | Audit SQS queue | Page-view audit events (`VIEW_<PAGE>_SUCCESS/FAILURE`), secret `sqs-hmpps-audit-secret`, region `eu-west-2` | `server/middleware/auditPageView.ts`, `helm_deploy/hmpps-prison-roll-count/values.yaml` |
| datastore | Redis (ElastiCache) | Sessions (`connect-redis`) and system token store; secret `elasticache-redis` | `server/data/redisClient.ts`, `server/data/tokenStore/redisTokenStore.ts` |
| service | Prisoner Profile / Locations Inside Prison UI / Change Someone's Cell / Digital Prisons | Hyperlinks only (`PRISONER_PROFILE_URL`, `LOCATIONS_INSIDE_PRISON_URL`, `CHANGE_SOMEONES_CELL_URL`, `DIGITAL_PRISONS_URL`); prisoner profile and residential service receive `save-backlink?service=prison-roll-count` | `server/utils/linkHelpers.ts` |
| other | Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` | `server/utils/azureAppInsights.ts` |
| other | Required secrets/config (names only) | `AUTH_CODE_CLIENT_ID/SECRET`, `CLIENT_CREDS_CLIENT_ID/SECRET`, `SESSION_SECRET`, `REDIS_HOST`, `REDIS_AUTH_TOKEN`, `AUDIT_SQS_QUEUE_URL`, `AUDIT_SQS_QUEUE_NAME` | `helm_deploy/hmpps-prison-roll-count/values.yaml` |
| package | `@ministryofjustice/hmpps-audit-client`, `hmpps-connect-dps-components`, `hmpps-connect-dps-shared-items`, `hmpps-monitoring`, `express`, `nunjucks`, `passport-oauth2`, `redis`, `superagent`, `govuk-frontend` | Runtime dependencies | `package.json` |

The service names in the machine-readable list (`prison-api`, `prisoner-search`, `hmpps-auth` etc.) are derived from hostnames and config keys, not from a declared name field; treat them as best-effort.
