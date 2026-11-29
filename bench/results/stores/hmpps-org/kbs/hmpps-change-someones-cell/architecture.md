---
title: Architecture
summary: Context, container and component view of the Express/Nunjucks cell-move web UI, its middleware chain, layered code structure, key design decisions and directory layout.
order: 10
sources:
  - server/app.ts
  - server/routes/index.ts
  - server/services/index.ts
  - server/data/index.ts
  - server/config.ts
  - docs/cell-move-architecture-and-replatform.md
---

# Architecture

`hmpps-change-someones-cell` is a server-rendered Node.js/TypeScript web application (Express 4 + Nunjucks + GOV.UK Frontend). It has no database of its own: it is a UI over several HMPPS APIs. Session state and cached OAuth tokens live in Redis.

## Context view

```mermaid
flowchart LR
  staff["Prison staff (role ROLE_CELL_MOVE)"]
  subgraph svc["hmpps-change-someones-cell"]
    web["Express web app (port 3000)"]
    metrics["Metrics app (port 3001, /metrics)"]
  end
  redis[("Redis: sessions and tokens")]
  auth["HMPPS Auth"]
  cellApi["hmpps-change-someones-cell-api"]
  loc["locations-inside-prison-api"]
  ps["prisoner-search"]
  prisonApi["prison-api"]
  others["alerts-api, non-associations-api, manage-users-api, prison-register, frontend-components, token-verification-api"]
  audit["HMPPS Audit SQS queue"]
  ga["Google Analytics"]
  ai["Azure Application Insights"]

  staff --> web
  web --> redis
  web --> auth
  web --> cellApi
  web --> loc
  web --> ps
  web --> prisonApi
  web --> others
  web --> audit
  web --> ga
  web --> ai
```

Users are prison staff who hold `ROLE_CELL_MOVE` (`server/app.ts:48`). Links out to the DPS home, prisoner profile and establishment roll come from `DPS_URL`, `PRISONER_PROFILE_URL` and `ESTABLISHMENT_ROLL_URL` (`server/config.ts`).

## Container / component view

The deployable is one container (`ghcr.io/ministryofjustice/hmpps-change-someones-cell`, port 3000; see `helm_deploy/hmpps-change-someones-cell/values.yaml`). Inside it the code is layered:

```mermaid
flowchart TD
  mw["Middleware chain (server/middleware)"]
  routers["Routers (server/routes)"]
  ctrl["Controllers (server/controllers)"]
  svcs["Services (server/services)"]
  clients["API clients (server/data)"]
  views["Nunjucks views (server/views)"]
  mw --> routers --> ctrl
  ctrl --> svcs --> clients
  ctrl --> views
  clients --> rest["RestClient (superagent + metrics)"]
```

| Layer | Location | Responsibility |
|---|---|---|
| Entry | `server/index.ts`, `server/app.ts` | Builds services and the Express app; starts the metrics app |
| Middleware | `server/middleware/` | Auth, session, CSRF, audit, current user, client token, frontend components |
| Routers | `server/routes/` | Map URLs to controllers (see [Flows](flows.md)) |
| Controllers | `server/controllers/cellMove/` | One factory per page; take `services` and return handlers |
| Services | `server/services/` | Thin orchestration over clients (`PrisonerCellAllocationService`, `LocationService`, `PrisonerDetailsService`, `NonAssociationsService`, `AnalyticsService`, `MetricsService`, `UserService`, `FeComponentsService`) |
| Data | `server/data/` | One client class per upstream API plus Redis token store; see [Downstream API clients](components/api-clients.md) |
| Views | `server/views/`, `assets/` | Nunjucks templates, SCSS and client JS |

Dependency wiring is manual: `dataAccess()` (`server/data/index.ts`) constructs every client; `services()` (`server/services/index.ts`) builds services from them; routers receive the `Services` object.

### Middleware order (server/app.ts)

1. Prometheus `metricsMiddleware`, health endpoints `/health`, `/ping`, `/info`.
2. Helmet web security, Redis-backed session, body/cookie parsing, static assets, Nunjucks.
3. `setUpAuthentication` (passport OAuth2 against HMPPS Auth).
4. `auditPageView` on every GET, placed before authorisation so refused requests are still audited.
5. `authorisationMiddleware(['ROLE_CELL_MOVE'])`: decodes the user JWT `authorities`; otherwise redirects to `/authError` or `/sign-in`.
6. CSRF (`csrf-sync`), frontend components header/footer fetch, current user, `populateClientToken`, `returnToService`, `referrerUrl`.
7. `setupApiRoutes` (`GET /app/images/:offenderNo/data`), then `routes()`; 404 and `errorHandler` last.

## Key design decisions

- **Single system token for downstream calls.** `res.locals.systemClientToken` is a client-credentials token minted with the signed-in user's `username` (`server/data/hmppsAuthClient.ts`) and cached in Redis per username. All API calls use it, so NOMIS audit columns and case notes attribute to the real user. `res.locals.user.token` is only used for the role check.
- **Moves are delegated to `hmpps-change-someones-cell-api`.** `docs/cell-move-architecture-and-replatform.md` is a draft that describes an older design (whereabouts-api `POST /cell/make-cell-move`, prison-api C-SWAP). The code has since moved: `CellMovementsApiClient` (`server/data/cellMovementsApiClient.ts`) calls the new API, and no whereabouts client exists in `server/data`. Treat the doc as historical rationale (why the new API stores the comment text, why the token carries a username) rather than current state.
- **No bookingId in move calls.** The new API resolves the booking from the prisoner number.
- **Reception rules live upstream.** `hasSpace` and the reception roll come from locations-inside-prison (`/location-occupancy/reception/{prisonId}`); the UI does not recompute them (`server/services/prisonerCellAllocationService.ts`).
- **Error mapping in the controller.** From the cell-movements API: 400 → `cell-not-available` page, 423 → flash error "open in P-Nomis", other errors rethrown (`server/controllers/cellMove/confirmCellMove.ts:98`).
- **Longer timeout for moves.** `cellMovementsApi` response/deadline default to 15s versus 10s elsewhere (`server/config.ts:125`).
- **Fail-fast config.** `get(..., requireInProduction)` throws on missing env vars when `NODE_ENV=production`.

## Directory layout

| Path | Contents |
|---|---|
| `server/` | Application source (TypeScript, tests alongside as `*.test.ts`) |
| `server/utils/`, `server/monitoring/`, `logger.ts` | Nunjucks setup, App Insights helpers, Prometheus metrics app, bunyan logger |
| `assets/` | SCSS, images, client JS (`selectCell.js`, `card.js`) compiled/served statically |
| `integration_tests/` | Cypress specs (`e2e/`), wiremock mocks |
| `helm_deploy/` | Helm chart values for dev, preprod, prod |
| `.github/workflows/` | CI/CD and security scans |
| `docs/` | The replatform design note |

See [Development](development.md) for build and deploy, and [Interfaces](interfaces.md) for the exact upstream calls.
