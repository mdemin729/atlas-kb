---
title: Architecture
summary: Structure of the Book a Video Link UI - context, request pipeline, journeys, services and data clients, key design decisions and directory layout.
order: 10
sources:
  - server/app.ts
  - server/routes/index.ts
  - server/services/index.ts
  - server/data/restClient.ts
  - server/middleware/journeyDataMiddleware.ts
  - server/services/userService.ts
---

# Architecture

`hmpps-book-a-video-link-ui` is a server-rendered Express 5 / Nunjucks / GOV.UK Frontend web application. It has no database of its own: all domain state lives in the Book A Video Link API, and the UI keeps only session state (in Redis in deployed environments).

## Context

```mermaid
flowchart LR
  courtUser["Court user"]
  probUser["Probation user (nDelius or external)"]
  admin["BVLS admin"]
  ui["hmpps-book-a-video-link-ui"]
  auth["HMPPS Auth"]
  mua["Manage Users API"]
  tv["Token Verification API"]
  bavl["Book A Video Link API"]
  pos["Prisoner Offender Search API"]
  redis[("Redis (session, token cache)")]
  sqs["HMPPS audit SQS queue"]
  ai["Azure Application Insights"]
  courtUser --> ui
  probUser --> ui
  admin --> ui
  ui -->|"OAuth2 sign-in, client credentials"| auth
  ui --> mua
  ui --> tv
  ui --> bavl
  ui --> pos
  ui --> redis
  ui --> sqs
  ui --> ai
```

## Request pipeline

`server/app.ts` builds the middleware chain in this order: App Insights, health checks (`/health`, `/info`, `/ping`), Helmet, session (Redis or memory), body parsing, static assets, Nunjucks, passport auth, `authorisationMiddleware` (roles `ROLE_VIDEO_LINK_COURT_USER`, `ROLE_BVLS_ADMIN`, `ROLE_BVLS_PROBATION`), CSRF, flash, `setUpCurrentUser`, `migrateDeliusPreferencesMiddleware`, then `routes(services)`, a 404 and the error handler.

`server/routes/index.ts` then:

1. Short-circuits to a maintenance page when `config.maintenance.enabled`.
2. Mounts `/court/user-preferences` and `/probation/user-preferences`.
3. Redirects users with no saved court / probation-team preferences to those pages before anything else is reachable.
4. Mounts the journeys below.

| Mount | Code | Purpose |
|---|---|---|
| `/` | `server/routes/journeys/home` | Home page |
| `/admin` | `server/routes/journeys/admin` | Admin-only (`isAdminUser`, else 404): CSV extracts, prison/room/schedule configuration |
| `/{court,probation}/prisoner-search` | `journeys/bookAVideoLink/prisonerSearch` | Find a prisoner (`/search`, `/results`, `/prisoner-not-listed`) |
| `/court/booking` | `journeys/bookAVideoLink/court` | `create`, `request`, `amend`, `cancel` sub-journeys |
| `/probation/booking` | `journeys/bookAVideoLink/probation` | Same modes for probation meetings |
| `/{court,probation}/view-booking` | `journeys/viewBooking` | List, print, CSV download, single booking view |

Court and probation routers reject (404) users who are not of the matching type. See [Journeys and handlers](components/journeys.md).

## Layers

```mermaid
flowchart TD
  handlers["PageHandler classes (routes/journeys/**/handlers)"]
  services["Services (server/services)"]
  clients["API clients (server/data)"]
  rest["RestClient (superagent, agentkeepalive)"]
  tokens["TokenStore (Redis or in-memory)"]
  handlers --> services --> clients --> rest --> tokens
```

`server/services/index.ts` wires everything by hand (no DI container): `dataAccess()` creates the three API clients, and each service takes a client in its constructor. Handlers receive services in their constructors from the `*Routes` functions.

## Key design decisions

- **System tokens on behalf of a user.** `RestClient` (`server/data/restClient.ts`) by default calls APIs with a client-credentials token requested from HMPPS Auth with the signed-in `username` (cached per username in the token store, TTL = expiry − 60s). Only `ManageUsersApiClient.getUser` uses the user's own token (`TokenType.USER_TOKEN`).
- **User type derived at request time.** `UserService.getUser` calls Manage Users API and decodes the JWT: court users are external accounts in group `VIDEO_LINK_COURT_USER`; probation users are external accounts in group `VIDEO_LINK_PROBATION_USER` or nDelius accounts with role `BVLS_PROBATION`; admins are external accounts with `BVLS_ADMIN`.
- **Per-tab journey state.** `server/middleware/journeyDataMiddleware.ts` redefines `req.session.journey.<name>` as getters/setters keyed by a `journeyId` path segment, so several browser tabs can run the same journey concurrently. At most 20 journeys are retained per session (oldest evicted).
- **Page handler convention.** Every page implements `PageHandler` (`GET`, optional `POST`, `BODY` class-validator DTO, `PAGE_NAME`). The `route()` helper in each router wires `logPageViewMiddleware` (audit event per view) and `validationMiddleware` for POST.
- **Feature toggles via env.** `config.featureToggles` controls grey-release, probation-only and court-only prisons, alternative-room selection and time-based room blocking; see [Development](development.md).
- **Temporary migration.** `migrateDeliusPreferencesMiddleware` calls the API's `delius-migrate` endpoint to move probation-team preferences from external accounts to nDelius accounts; app.ts marks it temporary.

## Directory layout

| Path | Contents |
|---|---|
| `server/index.ts`, `server/app.ts`, `server/config.ts` | Entry point, app factory, env-driven config |
| `server/middleware/` | Auth, session, CSRF, security, journey and validation middleware |
| `server/routes/` | Routers and handlers per journey; `enumerator/` for enums |
| `server/services/` | Business-level services over API clients |
| `server/data/` | API clients, Redis client, token stores |
| `server/@types/` | Generated OpenAPI types for the three APIs, Express augmentation |
| `server/views/`, `assets/` | Nunjucks templates, SCSS and client JS (built by `esbuild/`) |
| `integration_tests/` | Playwright tests and WireMock stubs |
| `helm_deploy/` | Helm chart and per-environment values |
