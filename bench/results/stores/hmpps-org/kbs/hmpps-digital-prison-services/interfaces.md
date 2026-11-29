---
title: Interfaces
summary: HTTP routes the app serves and the upstream APIs, Contentful, Redis, SQS, Gotenberg and packages it consumes.
order: 60
sources:
  - server/routes/index.ts
  - server/config.ts
  - server/data/prisonApiClient.ts
  - server/data/prisonerSearchApiClient.ts
  - server/data/healthAndMedicationRestApiClient.ts
  - server/data/locationsInsidePrisonRestApiClient.ts
  - server/data/gotenbergApiClient.ts
  - helm_deploy/hmpps-digital-prison-services/values.yaml
  - package.json
provides:
  - kind: http-endpoint
    name: "GET /"
    note: DPS homepage
  - kind: http-endpoint
    name: "GET /dietary-requirements"
  - kind: http-endpoint
    name: "GET /dietary-requirements/print-all"
  - kind: http-endpoint
    name: "GET /whats-new"
  - kind: http-endpoint
    name: "GET /prisoner-search"
  - kind: http-endpoint
    name: "GET /global-search"
  - kind: http-endpoint
    name: "GET /change-caseload"
  - kind: http-endpoint
    name: "GET /api/prisoner/{prisonerNumber}/image/data"
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
consumes:
  - kind: service
    name: "hmpps-auth"
    note: HMPPS_AUTH_URL, OAuth2 authorize/token
  - kind: service
    name: "hmpps-token-verification-api"
    note: TOKEN_VERIFICATION_API_URL
  - kind: service
    name: "prison-api"
    note: PRISON_API_URL
  - kind: service
    name: "prisoner-search"
    note: PRISONER_SEARCH_API_URL
  - kind: service
    name: "hmpps-health-and-medication-api"
    note: HEALTH_AND_MEDICATION_API_URL
  - kind: service
    name: "hmpps-locations-inside-prison-api"
    note: LOCATIONS_INSIDE_PRISON_API_URL
  - kind: service
    name: "hmpps-digital-prison-services-components"
    note: DPS frontend components API, COMPONENT_API_URL
  - kind: service
    name: "gotenberg"
  - kind: service
    name: "contentful"
    note: GraphQL content API
  - kind: http-endpoint
    name: "GET /api/prison/roll-count/{prisonId}/summary"
  - kind: http-endpoint
    name: "PUT /api/users/me/activeCaseLoad"
  - kind: http-endpoint
    name: "GET /global-search"
    note: Prisoner Search API
  - kind: http-endpoint
    name: "GET /prison/{prisonId}/prisoners"
    note: Prisoner Search API
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/filters"
    note: Health and Medication API
  - kind: http-endpoint
    name: "GET /locations/prison/{prisonId}/residential-first-level"
  - kind: datastore
    name: "redis"
    note: sessions and token store (ElastiCache)
  - kind: topic
    name: "sqs-hmpps-audit"
    note: audit queue via AUDIT_SQS_QUEUE_URL
  - kind: package
    name: "@ministryofjustice/hmpps-connect-dps-components"
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "@ministryofjustice/hmpps-azure-telemetry"
  - kind: package
    name: "express"
  - kind: package
    name: "contentful"
---
# Interfaces

The service is a browser-facing web app; it publishes no events or packages. Hostnames of upstream services are injected by environment (`helm_deploy/values-*.yaml`), so service names below are the conventional HMPPS names, inferred from config keys, not from a literal in code.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /` | Homepage; `POST /search` redirects to search | `server/routes/index.ts` |
| http-endpoint | `GET /dietary-requirements` | Also `POST /`, `GET /filters`, `GET /print-all` (PDF); needs role `DIET_AND_FOOD_ALLERGIES_REPORT` | `server/routes/dietaryRequirementsRouter.ts` |
| http-endpoint | `GET /whats-new` | Plus `/whats-new/:slug` | `server/routes/whatsNewRouter.ts` |
| http-endpoint | `GET /prisoner-search` | Also POST; flag `PRISONER_SEARCH_ENABLED` | `server/routes/index.ts` |
| http-endpoint | `GET /global-search` | And `/global-search/results`; role `GLOBAL_SEARCH` | `server/routes/index.ts` |
| http-endpoint | `GET /change-caseload` | Also POST | `server/routes/index.ts` |
| http-endpoint | `GET /api/prisoner/{prisonerNumber}/image/data` | Prisoner image proxy | `server/routes/index.ts` |
| http-endpoint | `GET /health` | Also `/ping`, `/info` | `server/middleware/setUpHealthChecks.ts` |
| other | Managed pages | `/accessibility-statement`, `/privacy-policy`, `/terms-and-conditions`, `/cookies-policy`, `/learn-more-about-dps` | `server/routes/managedPageRouter.ts` |
| other | Auth routes | `/sign-in`, `/sign-in/callback`, `/sign-out`, `/account-details` | `server/middleware/setUpAuthentication.ts` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | hmpps-auth | `HMPPS_AUTH_URL` / `HMPPS_AUTH_EXTERNAL_URL`; `/oauth/authorize`, `/oauth/token`; health `/health/ping` | `server/config.ts`, `server/middleware/setUpAuthentication.ts` |
| service | token verification API | `TOKEN_VERIFICATION_API_URL`, when `TOKEN_VERIFICATION_ENABLED` | `server/config.ts` |
| service | prison-api | `GET /api/prison/roll-count/{prisonId}/summary`, `PUT /api/users/me/activeCaseLoad`, `GET /api/movements/offenders/latest-arrival-date`, `GET /api/bookings/offenderNo/{n}/image/data` | `server/data/prisonApiClient.ts` |
| service | prisoner-search | `GET /prisoner/{n}`, `GET /prison/{prisonId}/prisoners`, `GET /global-search` | `server/data/prisonerSearchApiClient.ts` |
| service | health and medication API | `GET /prisons/{prisonId}`, `GET /prisons/{prisonId}/filters` | `server/data/healthAndMedicationRestApiClient.ts` |
| service | locations inside prison API | `GET /locations/prison/{prisonId}/residential-first-level` (system token) | `server/data/locationsInsidePrisonRestApiClient.ts` |
| service | DPS frontend components API | `COMPONENT_API_URL`; header, footer, shared services | `server/app.ts` |
| service | gotenberg | `POST /forms/chromium/convert/html`; sidecar in Helm chart | `server/data/gotenbergApiClient.ts`, `helm_deploy/hmpps-digital-prison-services/values.yaml` |
| service | Contentful | GraphQL: `whatsNewPostCollection`, `outageBannerCollection`, `managedPageCollection` | `server/services/contentfulService.ts` |
| datastore | Redis | `REDIS_HOST`, `REDIS_AUTH_TOKEN`; session and token store | `server/data/index.ts`, `server/config.ts` |
| topic | audit SQS queue | `AUDIT_SQS_QUEUE_URL` from secret `sqs-hmpps-audit-secret` | `helm_deploy/hmpps-digital-prison-services/values.yaml`, `server/services/auditService.ts` |
| other | Sentry, Azure Application Insights, Google Tag Manager | `SENTRY_DSN`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `TAG_MANAGER_CONTAINER_ID` | `server/config.ts` |
| package | `@ministryofjustice/hmpps-*` | connect-dps-components, auth-clients, rest-client, audit-client, monitoring, azure-telemetry, connect-dps-shared-items | `package.json` |
| package | `express`, `passport`, `nunjucks`, `govuk-frontend`, `@apollo/client`, `contentful` | runtime stack | `package.json` |

Secret/config names only: `API_CLIENT_ID/SECRET`, `SYSTEM_CLIENT_ID/SECRET`, `SESSION_SECRET`, `CONTENTFUL_ACCESS_TOKEN`.
