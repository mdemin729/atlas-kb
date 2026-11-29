---
title: Architecture
summary: Context, container and component view of the prison roll count web app, its design decisions (dual Prison API / Locations API sourcing, system tokens) and how directories map to parts.
order: 10
sources:
  - server/app.ts
  - server/config.ts
  - server/routes/index.ts
  - server/services/index.ts
  - helm_deploy/hmpps-prison-roll-count/values.yaml
---

# Architecture

`hmpps-prison-roll-count` is a single deployable: a server-rendered Node.js/Express 5 web application (Nunjucks templates + GOV.UK Frontend). It has no database of its own; every page is composed at request time from upstream HMPPS APIs.

## Context

```mermaid
flowchart LR
  staff["Prison staff (ROLE_PRISON)"]
  app["hmpps-prison-roll-count<br/>Express + Nunjucks"]
  auth["HMPPS Auth (OAuth2)"]
  tokenv["Token Verification API"]
  prisonApi["Prison API"]
  locApi["Locations Inside Prison API"]
  psearch["Prisoner Search API"]
  fec["Frontend Components API"]
  audit["HMPPS audit SQS queue"]
  redis["Redis / ElastiCache"]
  other["Prisoner Profile, Locations Inside Prison UI,<br/>Change Someone's Cell, Digital Prisons"]
  staff --> app
  app --> auth
  app --> tokenv
  app --> prisonApi
  app --> locApi
  app --> psearch
  app --> fec
  app --> audit
  app --> redis
  app -.->|"links out"| other
```

## Request pipeline (components)

The middleware order in `server/app.ts` is the core structure:

1. App Insights, health endpoints (`/health`, `/info`, `/ping`), helmet, session (Redis when `REDIS_ENABLED`), request parsing, static assets, Nunjucks, feature flags.
2. `setUpAuthentication` – passport OAuth2 against HMPPS Auth (authorization-code flow), then token verification.
3. `auditPageView` – registered *before* authorisation so refused requests are still audited.
4. `authorisationMiddleware(['ROLE_PRISON'])`, CSRF, `setUpCurrentUser`.
5. `populateClientToken` – a client-credentials system token issued *on behalf of the username* (`req.middleware.clientToken`).
6. `getFrontendComponents` (header/footer HTML from the Frontend Components API), `ensureActiveCaseLoadSet`.
7. `routes(services)` → `EstablishmentRollController` → services → REST clients.

See [Auth and middleware](components/auth-and-middleware.md) and [Roll count pages](components/roll-count-pages.md).

## Layers

```mermaid
flowchart TD
  routes["server/routes/index.ts"] --> ctrl["controllers/establishmentRollController.ts<br/>imageController.ts"]
  ctrl --> svc["services: establishmentRollService,<br/>movementsService, locationsService, userService"]
  svc --> clients["data/: prisonApiRestClient,<br/>locationsInsidePrisonApiClient,<br/>prisonerSearchClient, hmppsAuthClient"]
  clients --> rest["data/restClient.ts (superagent)"]
  ctrl --> views["views/pages/*.njk"]
```

## Key design decisions

- **No local persistence.** All data is fetched live; sorting, filtering and pagination (`PAGE_SIZE`, default 5) are done in memory in the controller/service after fetching the full list.
- **Two sources for roll counts.** Per prison, `EstablishmentRollService.isResiLocationServiceActive` reads `GET /prison-configuration/{prisonId}` from the Locations Inside Prison API; if `resiLocationServiceActive === 'ACTIVE'`, roll counts and cell data come from that API (working capacity), otherwise from Prison API (NOMIS-derived, max capacity fallback). `/locations/` forces the Locations API path.
- **Feature flag** `FLAG_E_ROLL_REBUILD` (`config.featureFlags.eRollRebuild`) gates the Overnights card and residential-service links; enabled in prod. `FEATURE_FLIPPER_ENABLED=true` exposes `/set-feature-flag` and `/reset-feature-flags` (for tests).
- **System tokens, not user tokens, for API calls.** API clients are built per request with the system token carrying the user's name for downstream auditing.
- **Prisoner details come from Prisoner Search**, joined in memory to movement rows from Prison API (`movementsService.ts`).
- **Audit** of every page view via `@ministryofjustice/hmpps-audit-client` (SQS); disabled in prod values (`AUDIT_ENABLED: "false"` in `helm_deploy/values-prod.yaml`) although enabled in base values.

## Directory map

| Path | Role |
| --- | --- |
| `server/index.ts`, `server/app.ts` | Boot and middleware pipeline |
| `server/config.ts` | All env-driven configuration |
| `server/routes/` | Route table |
| `server/controllers/` | Request handlers, filtering, pagination |
| `server/services/` | Business logic joining APIs |
| `server/data/` | REST clients, token store (Redis/in-memory), interfaces |
| `server/middleware/` | Auth, session, CSRF, audit, health, feature flags |
| `server/views/` | Nunjucks pages, macros, partials |
| `server/utils/` | Link helpers (`linkHelpers.ts`), movement-type inference (`movementType.ts`), nunjucks setup |
| `assets/` | SCSS and client JS (`establishment-roll.js`, `printPage.js`) built by `esbuild/` |
| `integration_tests/` | Cypress specs, page objects, wiremock stubs |
| `helm_deploy/` | Helm chart values per environment |
