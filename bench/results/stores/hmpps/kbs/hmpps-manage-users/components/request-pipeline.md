---
title: Request pipeline
summary: Order and behaviour of the global Express middleware - health, helmet CSP, Redis session, OAuth2 sign-in, token verification, CSRF, JWT-derived current user and error handling.
order: 30
sources:
  - server/app.ts
  - server/middleware/setUpHealthChecks.ts
  - server/middleware/setUpWebSecurity.ts
  - server/middleware/setUpWebSession.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/authorisationMiddleware.ts
  - server/middleware/setUpCsrf.ts
  - server/middleware/setUpCurrentUser.ts
  - server/errorHandler.ts
  - server/utils/azureAppInsights.ts
  - server/utils/nunjucksSetup.ts
---

# Request pipeline

Every request goes through the middleware chain registered in `server/app.ts`. The order matters. Health endpoints come first, so they need no session or login. The routes come only after the user is authenticated and has been enriched from the JWT.

## Middleware order

```mermaid
flowchart TD
  req["Incoming request"] --> health["setUpHealthChecks<br/>/health /info /ping"]
  health --> sec["setUpWebSecurity<br/>CSP nonce + helmet"]
  sec --> sess["setUpWebSession<br/>express-session, X-Request-Id"]
  sess --> parse["setUpWebRequestParsing"]
  parse --> stat["setUpStaticResources"]
  stat --> njk["nunjucksSetup"]
  njk --> authn["setUpAuthentication<br/>passport OAuth2 + token verify"]
  authn --> authz["authorisationMiddleware<br/>token present?"]
  authz --> csrf["setUpCsrf<br/>csrf-sync, body _csrf"]
  csrf --> cu["setUpCurrentUser<br/>decode JWT, caseloads"]
  cu --> tel["addUserMetadataToTelemetry"]
  tel --> routes["routes(services)"]
  routes --> nf["404 createError"]
  nf --> err["errorHandler"]
```

## Stages

### Health (`setUpHealthChecks.ts`)

`monitoringMiddleware` from `@ministryofjustice/hmpps-monitoring` serves `/health`, `/info` and `/ping`. One `endpointHealthComponent` is created per entry in `config.apis`: `hmppsAuth`, `tokenVerification` and `manageUsersApi`, each using its `healthPath` `/health/ping`. Kubernetes probes use `/ping`.

### Web security (`setUpWebSecurity.ts`)

- A 16-byte `cspNonce` is generated for each response and used for `script-src` and `style-src`. Templates must add `nonce="{{ cspNonce }}"` to any inline script or style.
- `form-action` allows `'self'` plus `HMPPS_AUTH_EXTERNAL_URL`, because sign-in and sign-out forms post or redirect to Auth.
- `crossOriginEmbedderPolicy: true`. `upgradeInsecureRequests` is turned off outside production.

### Session (`setUpWebSession.ts`)

- Uses a `RedisStore` (from `connect-redis`) when `REDIS_ENABLED=true`, otherwise a `MemoryStore`. Production sets Redis on (`helm_deploy/hmpps-manage-users/values.yaml`).
- Cookie `hmpps-manage-users.session`: `secure` when `config.https`, `sameSite: 'lax'`, `maxAge` from `WEB_SESSION_TIMEOUT_IN_MINUTES` (default 120, Helm sets 60). The cookie is `rolling`.
- Sets `X-Request-Id`, reusing the incoming header if one was sent, and stores it as `req.id`. `auditSearchRequest` uses it as the correlation id.

### Authentication (`setUpAuthentication.ts`)

The `passport-oauth2` strategy is configured with these values:

| Setting | Value |
|---|---|
| `authorizationURL` | `${HMPPS_AUTH_EXTERNAL_URL}/oauth/authorize` (browser-facing) |
| `tokenURL` | `${HMPPS_AUTH_URL}/oauth/token` (internal) |
| `callbackURL` | `${INGRESS_URL}/sign-in/callback` |
| `customHeaders.Authorization` | `Basic base64(AUTH_CODE_CLIENT_ID:AUTH_CODE_CLIENT_SECRET)` (`server/utils/clientCredentials.ts`) |
| Verify callback | Stores `{ token, username: params.user_name, authSource: params.auth_source }` as `req.user` |

Routes registered here: `/autherror` (401 page), `/sign-in`, `/sign-in/callback`, `/sign-out`, `/account-details`, `/terms` and, behind a feature switch, `/switch-account`.

After these routes, a gate runs on every other request. The request continues only if `req.isAuthenticated()` **and** `VerificationClient.verifyToken(req)` succeeds. Otherwise `req.session.returnTo` is set to the same-origin path and the user is redirected to `/sign-in`. Token verification is controlled by `TOKEN_VERIFICATION_ENABLED`, which is false by default and true in Helm. When it is disabled, the library's `verifyToken` is expected to pass. That behaviour is inside `@ministryofjustice/hmpps-auth-clients`, not in this repo.

**Open-redirect protection.** `returnTo` always goes through `toSameOriginPath`. `sameOriginReturnPath(referer, ingressUrl)` treats the attacker-controlled `Referer` on `/switch-account` the same way.

**Switch account** (`SWITCH_ACCOUNT_ENABLED`):

1. Stores the referring path as `returnTo`.
2. Calls `DELETE /token/self` on token-verification-api, best effort.
3. Calls `req.logout()` but keeps the session, so `returnTo` survives into the new OAuth flow.
4. Redirects to `/sign-in`.

**Sign out** destroys the session and redirects to `${authUrl}/sign-out?client_id=…&redirect_uri=${INGRESS_URL}`.

### Authorisation (`authorisationMiddleware.ts`)

This is only a backstop: if `res.locals.user.token` is missing, it redirects to `/sign-in`. Role checks happen per route. See [Authorisation and roles](../authorisation.md).

### CSRF (`setUpCsrf.ts`)

`csrf-sync` reads the token from `req.body._csrf`, not from a header. Two details:

- **Multipart requests skip the global check.** At this point in the chain the body has not been parsed, so the token is not available yet. A route that accepts uploads must apply the exported `csrfProtection` itself after `multer`. `POST /change-roles-in-bulk/upload-users` does this (`server/routes/bulkUserRoles/createRouter.ts:187`).
- With `NODE_ENV=test`, `csrfProtection` is a no-op.

`res.locals.csrfToken` is exposed to templates.

### Current user (`setUpCurrentUser.ts`)

Decodes the access token with `jwt-decode` and adds these fields to `res.locals.user`:

| Field | Source |
|---|---|
| `userId` | JWT `user_id` |
| `userUuid` | JWT `user_uuid` |
| `name`, `displayName` | JWT `name` (`displayName` is title-cased) |
| `userRoles` | JWT `authorities` with the `ROLE_` prefix removed, so `ROLE_CREATE_USER` becomes `CREATE_USER` |

For `authSource === 'nomis'` it also sets `staffId` and calls `GET /users/me/caseloads` to fill in `activeCaseload` and `caseloads`. A failure there is only logged as a warning. Commit `3b3a32d` changed this call so that it needs no special role. The header caseload display depends on it.

`telemetryMiddleware.addUserMetadataToTelemetry()` is registered after this step on purpose, so caseload data is available to telemetry (comment in `server/app.ts`).

### Error handling (`server/errorHandler.ts`)

- A 401 or 403 from Express or from an API call (`responseStatus` set by hmpps-rest-client) redirects the user to `/sign-out`. An expired or under-privileged token therefore logs the user out instead of showing an error page.
- Any other error renders `pages/error`. In production the message is generic and the stack trace is hidden.

## Views and telemetry setup

- `nunjucksSetup` (`server/utils/nunjucksSetup.ts`) loads templates from `server/views`, `govuk-frontend/dist` and `@ministryofjustice/frontend`.
- Template globals: `homeUrl` (Auth external URL), `dpsUrl`, `ingressUrl`, `allowListEnvironment`, `allowListSearchTitle`, `switchAccountEnabled`.
- Filters cover dates, dropdown values, filter panels, restricted roles and path builders such as `manageUserDetailsLink`. Asset URLs are resolved through `assets/manifest.json`, which esbuild writes.
- `server/utils/azureAppInsights.ts` initialises OpenTelemetry/Application Insights before anything else is imported (`server.ts`). It filters out spans for health and asset paths, and flushes telemetry on SIGTERM/SIGINT.
