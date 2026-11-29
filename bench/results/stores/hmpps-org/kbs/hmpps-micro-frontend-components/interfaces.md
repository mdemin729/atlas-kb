---
title: Interfaces
summary: HTTP endpoints this service exposes (components, header, footer, health, docs) and the APIs, Redis, Contentful and packages it consumes.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /components"
    note: Returns header/footer html, css, js plus user meta and CSP directives; needs x-user-token
  - kind: http-endpoint
    name: "GET /header"
    note: Deprecated; single header component
  - kind: http-endpoint
    name: "GET /footer"
    note: Deprecated; single footer component
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /ping"
  - kind: http-endpoint
    name: "GET /info"
    note: Build info
  - kind: http-endpoint
    name: "GET /api-docs"
    note: Swagger UI
  - kind: service
    name: "hmpps-micro-frontend-components"
    note: Image ghcr.io/ministryofjustice/hmpps-micro-frontend-components
  - kind: datastore
    name: "applicationInfo"
    note: Redis key written by the services cronjob
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS, /issuer, /health/ping, OAuth login, client credentials
  - kind: service
    name: "Token Verification API"
    note: /health/ping and token verification for develop routes
  - kind: service
    name: "Manage Users API"
  - kind: service
    name: "Prison API"
  - kind: service
    name: "Allocations API"
  - kind: service
    name: "Locations Inside Prison API"
  - kind: service
    name: "Prison Register API"
  - kind: service
    name: "Contentful"
    note: GraphQL managedPageCollection
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/caseloads"
  - kind: http-endpoint
    name: "PUT /api/users/me/activeCaseLoad"
  - kind: http-endpoint
    name: "GET /prisons/{prisonCode}/staff/{staffId}/job-classifications"
  - kind: http-endpoint
    name: "GET /locations/prison/{prisonId}/residential-first-level"
  - kind: http-endpoint
    name: "GET /prisons"
  - kind: http-endpoint
    name: "GET /info"
    note: Polled on many HMPPS services by the cronjob for activeAgencies
  - kind: datastore
    name: "Redis"
    note: ElastiCache; cache, sessions, token store
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-azure-telemetry"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
  - kind: package
    name: "express"
  - kind: package
    name: "@apollo/client"
  - kind: package
    name: "@sentry/node"
  - kind: package
    name: "redis"
sources:
  - server/routes/componentRoutes.ts
  - server/routes/developRoutes.ts
  - server/config.ts
  - server/data/index.ts
  - server/services/index.ts
  - scripts/getReleaseStatus.ts
  - package.json
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /components` | Query `component` (repeatable: `header`, `footer`), optional `caseloadChangeNotification=true`; header `x-user-token` (user JWT). Response `{header, footer, meta}` | `server/routes/componentRoutes.ts:159` |
| http-endpoint | `GET /header` | Deprecated single component | `server/routes/componentRoutes.ts:73` |
| http-endpoint | `GET /footer` | Deprecated single component | `server/routes/componentRoutes.ts:101` |
| http-endpoint | `GET /health`, `/ping`, `/info` | Health aggregate (503 if DOWN), liveness, build info | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /api-docs` | Swagger UI | `server/middleware/setUpSwagger.ts` |
| http-endpoint | `GET /develop`, `/develop/all`, `/develop/header`, `/develop/footer` | Browser previews behind HMPPS Auth login (not for service callers) | `server/routes/developRoutes.ts` |
| service | `hmpps-micro-frontend-components` | Container image and Kubernetes deployment, ingress host per env (`frontend-components[-env].hmpps.service.justice.gov.uk` per `readme/incorporating.md`) | `helm_deploy/hmpps-micro-frontend-components/values.yaml` |
| datastore | `applicationInfo` | Redis key (JSON `ServiceActiveAgencies[]`) written by cronjob | `scripts/getReleaseStatus.ts:137` |

Known consumer: the npm package `@ministryofjustice/hmpps-connect-dps-components` (per `readme/incorporating.md`; not in this repo).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | HMPPS Auth (`HMPPS_AUTH_URL`) | `/.well-known/jwks.json`, `/issuer`, `/health/ping`, `/account-details`; OAuth login for `/develop`; client credentials (`API_CLIENT_ID/SECRET`, `SYSTEM_CLIENT_ID/SECRET`) | `server/routes/componentRoutes.ts`, `server/config.ts` |
| service | Token Verification API (`TOKEN_VERIFICATION_API_URL`) | Optional (`TOKEN_VERIFICATION_ENABLED`) | `server/data/tokenVerification.ts`, `server/services/healthCheck.ts` |
| service | Manage Users API (`MANAGE_USERS_API_URL`) | `GET /prisonusers/{username}/caseloads` as system | `server/data/manageUsersApiClient.ts:17` |
| service | Prison API (`PRISON_API_URL`) | `PUT /api/users/me/activeCaseLoad` as user | `server/data/prisonApiClient.ts:18` |
| service | Allocations API (`ALLOCATIONS_API_URL`) | `GET /prisons/{prisonCode}/staff/{staffId}/job-classifications` | `server/data/AllocationsApiClient.ts:20` |
| service | Locations Inside Prison API (`RESIDENTIAL_LOCATIONS_API_URL`) | `GET /locations/prison/{id}/residential-first-level` | `server/data/locationsInsidePrisonApiClient.ts:18` |
| service | Prison Register API (`PRISON_REGISTER_API_URL`) | `GET /prisons` | `server/data/prisonRegisterApiClient.ts:21` |
| service | Contentful (`CONTENTFUL_HOST`, `CONTENTFUL_SPACE_ID`, `CONTENTFUL_ENVIRONMENT`, `CONTENTFUL_ACCESS_TOKEN`) | GraphQL query `managedPageCollection` | `server/services/contentfulService.ts`, `server/services/index.ts` |
| http-endpoint | `GET /info` on other HMPPS services | Cronjob reads `activeAgencies` (activities, adjudications, alerts, CAS2, CSIP, reporting, etc.; list in `endpoints`) | `scripts/getReleaseStatus.ts:57` |
| datastore | Redis | Keys `<user>_meta_data`, `<user>_<caseload>_allocation`, `activePrisonIds`, `applicationInfo`; sessions; system tokens. Config `REDIS_HOST`, `REDIS_AUTH_TOKEN`, `REDIS_TLS_ENABLED` | `server/services/cacheService.ts`, `server/data/prisonRegisterStore.ts` |
| service | Sentry (`SENTRY_DSN`), Azure Application Insights (`APPLICATIONINSIGHTS_CONNECTION_STRING`) | Error and telemetry reporting | `server/config.ts`, `values.yaml` |
| package | `@ministryofjustice/hmpps-rest-client`, `hmpps-auth-clients`, `hmpps-azure-telemetry`, `frontend`, `govuk-frontend`, `express`, `@apollo/client`, `@sentry/node`, `redis` | Main runtime libraries (more in `package.json`) | `package.json` |

Service URLs for ~60 linked DPS apps (`NEW_DPS_URL`, `OLD_DPS_URL`, `ACTIVITIES_URL`, …) are only used to build links, not called. Secrets (names only): `SESSION_SECRET`, `API_CLIENT_SECRET`, `SYSTEM_CLIENT_SECRET`, `CONTENTFUL_ACCESS_TOKEN`, `REDIS_AUTH_TOKEN`.
