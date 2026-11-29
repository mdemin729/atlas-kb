---
title: Architecture
summary: C4-style view of hmpps-manage-users - a server-rendered Express UI that fronts hmpps-manage-users-api, with HMPPS Auth sign-in, Redis sessions and SQS auditing.
order: 10
sources:
  - server/app.ts
  - server/index.ts
  - server/data/index.ts
  - server/services/index.ts
  - server/routes/index.ts
  - server/config.ts
  - helm_deploy/hmpps-manage-users/values.yaml
  - docker-compose.yml
---

# Architecture

## What the system is

`hmpps-manage-users` ("Manage HMPPS Auth Accounts", `README.md`) is a single deployable Node.js web application. It renders GOV.UK-styled pages with Nunjucks. Administrators use it to manage user accounts that sign in through HMPPS Auth: DPS/NOMIS prison staff users, external (non-DPS) users, groups, roles, email domains, an environment allow list and bulk role assignments.

The app has **no database of its own**. Every read and write of user data goes over REST to `hmpps-manage-users-api` (`server/data/manageUsersApiClient.ts`), and that API holds all the domain logic. This UI handles:

- sign-in,
- authorisation by role,
- form validation and flash-based form state,
- presentation,
- CSV download generation,
- audit events.

The project follows the structure of the `hmpps-template-typescript` template (`README.md`, "Keeping your app up-to-date").

## Context view

```mermaid
flowchart LR
  admin["Administrator<br/>(prison LSA, central admin,<br/>group manager, roles admin)"]
  subgraph system["hmpps-manage-users"]
    app["Express + Nunjucks UI<br/>port 3000"]
  end
  auth["HMPPS Auth<br/>sign-in, OAuth2"]
  tv["token-verification-api"]
  mua["hmpps-manage-users-api"]
  redis[("Redis<br/>sessions and tokens")]
  sqs["Audit SQS queue<br/>(hmpps-audit-api consumer)"]
  dps["DPS Core UI<br/>(DPS_ENDPOINT_URL)"]

  admin -->|"HTTPS browser"| app
  admin -->|"OAuth2 login redirect"| auth
  app -->|"POST /oauth/token"| auth
  app -->|"verify / revoke token"| tv
  app -->|"REST as user token"| mua
  app -->|"session store"| redis
  app -->|"audit events"| sqs
  app -.->|"links back to"| dps
```

`docker-compose.yml` shows what sits behind `hmpps-manage-users-api` when the stack runs locally: `nomis-user-roles-api` and `hmpps-external-users-api`. This UI never calls them directly. The README still lists them as dependencies because the API needs them.

## Container / component view

```mermaid
flowchart TD
  subgraph app["hmpps-manage-users (Node process, dist/server.js)"]
    pipeline["Middleware pipeline<br/>server/middleware/*"]
    routes["Feature routers<br/>server/routes/*"]
    routeMw["Route middleware<br/>authRoleGuard, form, download,<br/>restrictedRoles"]
    services["Services<br/>server/services/*"]
    presentation["Presentation and validation<br/>server/presentation/*"]
    views["Nunjucks views<br/>server/views/*"]
    client["ManageUsersApiClient<br/>server/data/manageUsersApiClient.ts"]
    audit["AuditService<br/>hmpps-audit-client"]
  end
  assets["Browser JS/CSS bundles<br/>assets/* built by esbuild"]

  pipeline --> routes
  routes --> routeMw
  routes --> services
  routes --> presentation
  routes --> views
  routes --> audit
  routeMw --> services
  services --> client
  views --> assets
```

| Part | Responsibility | Page |
|---|---|---|
| Middleware pipeline | Health, helmet/CSP, session, body parsing, static files, passport OAuth2, token verification, CSRF, current-user enrichment, telemetry | [Request pipeline](components/request-pipeline.md) |
| Feature routers | One router module per feature area, mounted by `server/routes/index.ts` | [DPS users](components/dps-users.md), [External users and groups](components/external-users-and-groups.md), [Roles, domains, allow list, CRS, bulk](components/admin-features.md) |
| Services + API client | Thin services wrapping one shared `ManageUsersApiClient`; CSV validation for bulk jobs | [API client and services](components/api-client-and-services.md) |
| Authorisation | Role guards per route, menu tiles per role | [Authorisation and roles](authorisation.md) |

## Composition and startup

`server.ts` imports `server/utils/azureAppInsights` first (telemetry), then `server/index.ts`, and listens on `PORT` (default 3000). `server/index.ts` builds the service graph and the Express app:

1. `dataAccess()` (`server/data/index.ts`) creates `applicationInfo`, an `AuthenticationClient` from `@ministryofjustice/hmpps-auth-clients` (backed by a `RedisTokenStore` when Redis is enabled, otherwise an `InMemoryTokenStore`), and a single `ManageUsersApiClient`.
2. `services()` (`server/services/index.ts`) creates the `AuditService` via `AuditServiceFactory.createInstance` and one instance of each domain service. Every domain service shares the same API client. The `hmppsAuthClient` from `dataAccess()` is not passed to any service. The repository has no system-token (client-credentials) calls; all API calls use the signed-in user's token (`asUser(token)`).
3. `createApp(services)` (`server/app.ts`) installs the middleware in a fixed order and then `routes(services)`. A catch-all 404 and `errorHandler` come last.

## Key design decisions

- **The user's token is forwarded on every API call.** Each client method passes `asUser(token)`, so `hmpps-manage-users-api` decides authorisation from the administrator's own roles. The UI also checks roles itself (`authRoleGuardMiddleware`) so it can hide pages and redirect early. The API remains the authority.
- **The UI is stateless apart from the session.** Multi-step journeys keep their state in the session or in flash messages:
  - the bulk role request lives in `req.session.bulkUserRolesRequest`;
  - search "back" links use `req.session.searchResultsUrl`;
  - form errors and the submitted body go into flash keys (`errors`, `requestBody`) in `server/middleware/route/formMiddleware.ts`.

  Because of this, any replica can serve any request when Redis is enabled. Dev, stage and preprod set `replicaCount: 2`.
- **Feature switches come from environment variables, not a flag service.** `MANAGE_USER_ALLOW_LIST_ENABLED` and `SWITCH_ACCOUNT_ENABLED` (`server/config.ts`). The allow list switch only hides the menu tiles; the routes are still guarded by `ROLE_MANAGE_USER_ALLOW_LIST` (see [Roles, domains, allow list, CRS, bulk](components/admin-features.md)).
- **API types are generated.** `generate-api-types.sh` runs `openapi-typescript` against the dev `manage-users-api` `/v3/api-docs` and writes `server/@types/manageUsersApi/index.d.ts`. Code imports aliases from the `manageUsersApiClient` path mapping (`server/@types/manageUsersApiClient/index.d.ts`).
- **All auditing goes through one library.** Page views, mutations, searches and downloads are logged through `@ministryofjustice/hmpps-audit-client` to an SQS queue. In production it is enabled with `AUDIT_ENABLED: true` and `AUDIT_SERVICE_NAME: "hmpps-manage-users"` (`helm_deploy/hmpps-manage-users/values.yaml`).
- **Hardened ingress.** The Helm values add an nginx rate limit (120 rpm per replica, returns 429), ModSecurity at paranoia level 2 and `X-Robots-Tag: noindex`.

## Directory layout

| Path | Contents |
|---|---|
| `server.ts`, `server/index.ts` | Process entry point and app/service wiring |
| `server/app.ts` | Express middleware order |
| `server/config.ts` | All environment-driven configuration |
| `server/middleware/` | Global middleware (`setUp*`) and `route/` middleware used by individual routers |
| `server/routes/` | Feature routers: `dpsUser/`, `externalUser/`, `groups/`, `roles/`, `emailDomains/`, `userAllowList/`, `crsGroups/`, `bulkUserRoles/`, shared handlers in `userCommon/`, URL definitions in `paths.ts`, audit enums in `audit.ts` |
| `server/services/` | Domain services, menu tiles, pagination |
| `server/data/` | `ManageUsersApiClient`, Redis client, data-access wiring |
| `server/presentation/` | View-model helpers, filters and `validation/` |
| `server/views/` | Nunjucks pages, partials (header, footer, layout) and components |
| `server/@types/` | Generated API types and Express augmentations |
| `assets/` | Browser TypeScript and SCSS, bundled by `esbuild/` |
| `integration_tests/` | Playwright specs, page objects and WireMock stubs |
| `helm_deploy/` | Helm chart (`generic-service`) and per-environment values |
