---
title: Architecture
summary: Context, module structure, request pipeline, design decisions and directory layout of the DPS homepage and prisoner search Express app.
order: 10
sources:
  - server/app.ts
  - server/services/index.ts
  - server/data/index.ts
  - server/routes/index.ts
  - server/config.ts
  - helm_deploy/hmpps-digital-prison-services/values.yaml
---
# Architecture

`hmpps-digital-prison-services` is a server-rendered Node/Express (TypeScript) web app. It is the DPS (Digital Prison Services) homepage plus prisoner search, a dietary requirements report and CMS-managed content pages. It replaces the homepage and search of the older `digital-prison-services` repo (`README.md`). It has no database of its own.

## Context view

```mermaid
flowchart LR
  user["Prison staff (browser)"]
  subgraph dps["hmpps-digital-prison-services"]
    app["Express app (port 3000)"]
    gotenberg["Gotenberg sidecar (PDF)"]
  end
  auth["HMPPS Auth (OAuth2)"]
  tokver["Token verification API"]
  feComp["DPS frontend components API"]
  prison["Prison API"]
  psearch["Prisoner Search API"]
  hm["Health and Medication API"]
  loc["Locations Inside Prison API"]
  contentful["Contentful GraphQL"]
  redis["Redis (ElastiCache)"]
  sqs["Audit SQS queue"]
  user --> app
  app --> auth
  app --> tokver
  app --> feComp
  app --> prison
  app --> psearch
  app --> hm
  app --> loc
  app --> contentful
  app --> redis
  app --> sqs
  app --> gotenberg
```

## Containers and modules

Deployed with Helm as two workloads in one chart (`helm_deploy/hmpps-digital-prison-services/values.yaml`): the app (`generic-service`, 4 replicas, port 3000) and an internal `gotenberg` deployment (image `gotenberg/gotenberg:8.17`, no ingress) used to render PDFs.

Inside the app (`server/`):

| Layer | Path | Role |
|---|---|---|
| Entry | `server/index.ts`, `server/app.ts` | Builds services then the Express app (`createApp`) |
| Middleware | `server/middleware/` | Health, security, session (Redis), auth (passport OAuth2), CSRF, caseload/user population, Sentry |
| Routes | `server/routes/` | URL mapping; `index.ts` wires controllers |
| Controllers | `server/controllers/` | Request parsing, rendering, orchestration |
| Services | `server/services/` | Business logic: `ContentfulService`, `DietReportingService`, `PdfRenderingService`, `PrisonerSearchService`, `GlobalSearchService`, `EstablishmentRollService`, `UserService`, `AuditService`, `MetricsService` |
| Data | `server/data/` | REST clients per upstream API; `dataAccess()` builds them once (throws if called twice) |
| Views | `server/views/` | Nunjucks templates |
| Assets | `assets/js`, `assets/scss` | Browser TypeScript and SCSS, bundled by `esbuild/esbuild` |

Services are constructed once in `services()` (`server/services/index.ts`) and injected into routers; clients are built per request from a token (`RestClientBuilder<T> = (token) => T`), except `LocationsInsidePrisonRestApiClient`, which uses a system (client-credentials) token via `hmppsAuthClient`.

## Request pipeline

Order in `server/app.ts` matters: health checks → web security → session → parsing → static → Nunjucks → authentication → `authorisationMiddleware(['ROLE_PRISON'])` → CSRF → `populateCurrentUser` → `populateClientToken` → `getFrontendComponents` (GET only, excluding paths starting `/api`) → `retrieveCaseLoadData` → `ensureActiveCaseLoadSet` → `populateUserLocations` → telemetry → routes → 404 → Sentry error handler → `errorHandler`.

## Key design decisions

- **Shared HMPPS libraries do the plumbing.** Auth clients, REST client, monitoring, audit, Azure telemetry and the DPS header/footer (`@ministryofjustice/hmpps-connect-dps-components`) come from MoJ packages rather than local code.
- **Header/footer/service list come from a remote component API**, with a fallback list (`server/utils/defaultServices`) and an outage flag if the component API data is missing (`server/controllers/ServiceData.ts`).
- **Content is externalised to Contentful** (What's New posts, outage banner, managed policy pages), cached in-process with `HmppsCache` (`config.cache`).
- **Feature flags via env**: `PRISONER_SEARCH_ENABLED` gates `/prisoner-search`, `/global-search` and the prisoner image API; `HEALTH_AND_MEDICATION_LOCATION_ARRIVAL_FILTERS_ENABLED` gates diet report location/recent-arrival filters (`server/config.ts`).
- **Role gating in controllers**: `GLOBAL_SEARCH` for global search, `DIET_AND_FOOD_ALLERGIES_REPORT` for the diet report; unauthorised users get the `notFound` view.
- **Config fails fast in production** for any variable declared `requireInProduction` (`get()` in `server/config.ts`).
- **ADRs** in `architecture-decision-record/`: prefer "prisoner" over "offender", `interface` over `type`, async/await.

See [Components](components/dietary-requirements-report.md), [Flows](flows.md), [Interfaces](interfaces.md).
