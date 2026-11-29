---
title: Web middleware and authentication
summary: How the Express middleware stack handles OAuth2 sign-in, token verification, roles, sessions, CSRF, CSP, health checks and user enrichment.
order: 20
sources:
  - server/app.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/authorisationMiddleware.ts
  - server/middleware/setUpCurrentUser.ts
  - server/middleware/setUpWebSession.ts
  - server/middleware/setUpCsrf.ts
  - server/middleware/setUpWebSecurity.ts
  - server/middleware/setUpHealthChecks.ts
  - server/middleware/auditSearchRequest.ts
---

# Web middleware and authentication

All files live in `server/middleware/`. Order is defined in `server/app.ts` (see [Architecture](architecture.md)).

| Middleware | Behaviour |
| --- | --- |
| `setUpHealthChecks` | Uses `monitoringMiddleware` from `@ministryofjustice/hmpps-monitoring`; routes `GET /health`, `/info`, `/ping`. One health component per entry in `config.apis` (hmppsAuth, tokenVerification, exampleApi) via `endpointHealthComponent`, probing `healthPath` `/health/ping`. |
| `setUpWebSecurity` | Per-request `res.locals.cspNonce`; helmet CSP (`defaultSrc 'self'`, script/style nonce, `formAction` allows HMPPS Auth external URL), `crossOriginEmbedderPolicy`. |
| `setUpWebSession` | `express-session`, cookie name `hmpps-template-typescript.session`, rolling, `sameSite: lax`, secure when HTTPS. Redis-backed (`connect-redis`) if `REDIS_ENABLED`, else `MemoryStore`. Also sets/propagates `X-Request-Id` into `req.id`. |
| `setUpAuthentication` | Passport `passport-oauth2` strategy against HMPPS Auth; see below. |
| `authorisationMiddleware(roles)` | Decodes the user JWT (`jwt-decode`), checks `authorities` against required roles (auto-prefixing `ROLE_`). Called with no roles in `app.ts`, so it only requires a logged-in token; unauthorised redirects to `/authError`. |
| `setUpCsrf` | `csrf-sync` synchroniser-token protection, token read from `req.body._csrf`; disabled when `NODE_ENV=test`. Exposes `res.locals.csrfToken`. |
| `setUpCurrentUser` | Decodes JWT into `res.locals.user` (`userId`, `userUuid`, `name`, `displayName`, `userRoles` without prefix; `staffId` when `authSource === 'nomis'`). |
| `auditSearchRequest` | Example per-route middleware that sends an audit event with subject type `SEARCH_TERM`. |

## Authentication flow

Routes registered by `setUpAuthentication`:

| Route | Purpose |
| --- | --- |
| `GET /sign-in` | Starts the `oauth2` Passport strategy (authorise URL = `HMPPS_AUTH_EXTERNAL_URL` + `/oauth/authorize`). |
| `GET /sign-in/callback` | Callback (`INGRESS_URL` + `/sign-in/callback`); success redirects to `req.session.returnTo` or `/`, failure to `/autherror`. |
| `GET /autherror` | Renders `autherror` with 401. |
| `/sign-out` | Logs out, destroys session, redirects to HMPPS Auth `/sign-out`. |
| `/account-details` | Redirects to HMPPS Auth account page. |

The token exchange uses `HMPPS_AUTH_URL` + `/oauth/token` with a Basic header built by `generateOauthClientToken` (`server/utils/clientCredentials.ts`). After the routes, a gate checks `req.isAuthenticated()` and `VerificationClient.verifyToken` (from `@ministryofjustice/hmpps-auth-clients`); failing that, the original URL is saved in `session.returnTo` and the user is redirected to `/sign-in`. Note the case difference: the middleware redirects to `/authError`, the route is `/autherror` (Express routing is case-insensitive by default).

## Gotchas

- Health routes sit before sessions, so they never touch Redis or auth.
- CSRF is skipped in test mode, which is why unit tests with `supertest` post without tokens.
- `req.session.returnTo` and `req.id` types are declared in `server/@types/express/index.d.ts`.
