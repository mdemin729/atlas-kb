---
title: Architecture
summary: Context, containers and components of the micro-frontend components service (Express app plus Kubernetes cronjob), design decisions and directory layout.
order: 10
sources:
  - server/app.ts
  - server/routes/componentRoutes.ts
  - server/routes/developRoutes.ts
  - server/services/index.ts
  - server/data/index.ts
  - scripts/getReleaseStatus.ts
  - helm_deploy/hmpps-micro-frontend-components/values.yaml
---

# Architecture

## Context

The service renders the HMPPS/DPS **header** and **footer** as HTML fragments (plus links to their CSS/JS) so that dozens of HMPPS UIs show the same chrome. Consumers call it server-side with the signed-in user's token in `x-user-token`.

```mermaid
flowchart LR
  consumer["HMPPS web apps (Express UIs)"]
  dev["Developer in browser"]
  subgraph svc["hmpps-micro-frontend-components"]
    app["Express app (server/)"]
    cron["services cronjob (scripts/getReleaseStatus.ts)"]
  end
  auth["HMPPS Auth"]
  tv["Token Verification API"]
  mu["Manage Users API"]
  prison["Prison API"]
  alloc["Allocations API"]
  loc["Locations Inside Prison API"]
  reg["Prison Register API"]
  contentful["Contentful (GraphQL)"]
  redis[("Redis (ElastiCache)")]
  infos["Service /info endpoints"]
  consumer -->|"GET /components, x-user-token"| app
  dev -->|"GET /develop/..."| app
  app --> auth
  app --> tv
  app --> mu
  app --> prison
  app --> alloc
  app --> loc
  app --> reg
  app --> contentful
  app <--> redis
  cron --> infos
  cron --> redis
```

## Containers

| Container | What | Evidence |
|---|---|---|
| Web app | Express 5 app, port 3000, image `ghcr.io/ministryofjustice/hmpps-micro-frontend-components`, 4 replicas | `helm_deploy/hmpps-micro-frontend-components/values.yaml` |
| Services cronjob | Same image, runs `require("./dist/scripts/getReleaseStatus").main()` on `services_cronjob_schedule`; fetches `/info` of other services and caches `applicationInfo` in Redis | `helm_deploy/hmpps-micro-frontend-components/templates/services-cronjob.yaml`, `scripts/getReleaseStatus.ts` |
| Redis | Shared cache for user access, allocation policies, prison IDs, system tokens, `applicationInfo`, sessions | `server/data/redisClient.ts`, `server/services/cacheService.ts` |

## Components inside the web app

`createApp` (`server/app.ts`) wires: Sentry, health checks, Helmet, session, request parsing, static assets, Nunjucks, passport authentication, CSRF, Swagger at `/api-docs`, then two routers.

| Component | Role |
|---|---|
| `server/routes/componentRoutes.ts` | Public API mounted at `/`. JWT validation (RS256, JWKS from HMPPS Auth) on `x-user-token`, then `populateCurrentUser`. See [Component API](components/component-api.md) |
| `server/routes/developRoutes.ts` | `/develop` preview pages, authenticated through HMPPS Auth login (passport) |
| `server/controllers/componentsController.ts` | Builds header/footer view models and the `meta` block |
| `server/services/componentRenderer.ts` | Renders `views/components/<name>.njk` into `{html, css, javascript}` |
| `server/services/userService.ts` | Resolves caseloads, active caseload, accessible services; see [User access and services](components/user-access.md) |
| `server/services/contentSecurityPolicyService.ts` | CSP directives returned in `meta.cspDirectives` |
| `server/services/contentfulService.ts` | Footer links from Contentful when `CONTENTFUL_FOOTER_LINKS_ENABLED=true` |
| `server/data/*Client.ts` | REST clients built on `@ministryofjustice/hmpps-rest-client` |

## Design decisions

- **Server-side composition via JSON.** Consumers get stringified HTML and absolute asset URLs (`config.ingressUrl` + hashed asset path from `assetMap`), so they need no build-time dependency. The `/header` and `/footer` endpoints are marked deprecated in the Swagger docs in favour of `/components`.
- **Stateless user auth.** Component routes verify the user JWT themselves via JWKS (`jwks-rsa`, cached a week); in `NODE_ENV=inttest` the token is only decoded, not verified (`server/routes/componentRoutes.ts:27`).
- **Prison users only get the rich metadata.** Only `authSource === 'nomis'` users trigger API lookups; others get empty `meta` (`server/controllers/componentsController.ts`).
- **Resilience over accuracy.** UserService returns default (empty) access on errors and suspends upstream calls after 100 errors for 5 minutes. Allocations API errors yield empty policies.
- **Service availability by cached `/info`.** Which services show for a user depends on roles plus per-prison activation; the cronjob decouples polling other services' `/info` from request time (feature flag `FEATURE_SERVICES_STORE_ENABLED`).
- **Build:** esbuild compiles TS, SCSS and assets and generates an OpenAPI spec from `@swagger` JSDoc (`esbuild/swaggerJSDocsPlugin.js`).

## Directory layout

| Path | Contents |
|---|---|
| `server/` | Express app (routes, controllers, services, data clients, middleware, views) |
| `assets/` | SCSS and client JS for header/footer, images |
| `scripts/` | `getReleaseStatus.ts` cronjob entry |
| `esbuild/` | Build configuration |
| `helm_deploy/` | Helm chart and per-env values |
| `integration_tests/` | Cypress tests and wiremock APIs |
| `readme/` | Extra docs (incorporating, configuring services, maintenance) |
| `docs/architecture/` | Structurizr `workspace.dsl` |
