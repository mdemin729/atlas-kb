---
title: Authentication and authorisation
summary: How users sign in via HMPPS Auth OAuth2, how tokens are verified and cached, which roles gate which routes, and how sessions, CSRF and health endpoints are set up.
order: 40
sources:
  - server/middleware/setUpAuthentication.ts
  - server/middleware/authorisationMiddleware.ts
  - server/middleware/roleCheckMiddleware.ts
  - server/middleware/populateClientToken.ts
  - server/data/authRole.ts
  - server/middleware/setUpHealthChecks.ts
  - server/config.ts
---
# Authentication and authorisation

## Sign-in (auth code flow)

`server/middleware/setUpAuthentication.ts` configures a `passport-oauth2` strategy against HMPPS Auth:

- authorize URL: `HMPPS_AUTH_EXTERNAL_URL` + `/oauth/authorize` (browser-facing); token URL: `HMPPS_AUTH_URL` + `/oauth/token` (server-side).
- client `AUTH_CODE_CLIENT_ID` / `AUTH_CODE_CLIENT_SECRET`; callback `INGRESS_URL` + `/sign-in/callback`; `state: true`.
- The verify callback stores `token`, `username` (`user_name`), `authSource`, `userRoles` (`authorities`) in the session user.

Routes: `/sign-in`, `/sign-in/callback`, `/sign-out` (destroys session, redirects to Auth sign-out), `/account-details` (redirect to Auth), `/autherror` (401), `/access-denied` (403).

After these, a guard requires `req.isAuthenticated()` **and** a successful `VerificationClient.verifyToken` against the Token Verification API (enabled via `TOKEN_VERIFICATION_ENABLED`); otherwise it stores `returnTo` and redirects to `/sign-in`.

## Roles

`server/data/authRole.ts`:

| Enum | Authority |
|---|---|
| `MOIC_ADMIN` | `ROLE_MOIC_ADMIN` |
| `SUPPORT` | `ROLE_NOMIS_BATCHLOAD` |
| `PRISON` | `ROLE_PRISON` |
| `PROBATION` | `ROLE_PROBATION` |

`authorisationMiddleware()` (global, no required roles) ensures a token exists and copies roles from the session or decodes `authorities` from the JWT. `roleCheckMiddleware` (per route, see [routes](mailbox-management.md)) redirects to `/access-denied` when the user holds none of the allowed roles.

## Service-to-API tokens (client credentials)

`populateClientToken` calls `hmppsAuthClient.getToken(username)` (`AuthenticationClient` from `@ministryofjustice/hmpps-auth-clients`, credentials `CLIENT_CREDS_CLIENT_ID` / `CLIENT_CREDS_CLIENT_SECRET`) and attaches it to `req.middleware.clientToken`; controllers read it via `clientToken(req)` (`server/routes/clientToken.ts`). Tokens are cached in Redis (`RedisTokenStore`) when Redis is enabled, else in memory.

## Sessions, CSRF, security

`setUpWebSession` uses `express-session` with `connect-redis` when Redis is enabled; `SESSION_SECRET` and `WEB_SESSION_TIMEOUT_IN_MINUTES` (default 120). CSRF via `csrf-sync` (`setUpCsrf.ts`); headers via `helmet` (`setUpWebSecurity.ts`).

## Health endpoints

`setUpHealthChecks.ts` exposes `GET /health`, `GET /info`, `GET /ping` using `@ministryofjustice/hmpps-monitoring`. `/health` checks each entry in `config.apis` (`hmppsAuth`, `tokenVerification`, `mailboxRegisterApi`) at `/health/ping`. Kubernetes liveness/readiness probes use `/ping`.

## Audit

`HmppsAuditClient` (`server/data/hmppsAuditClient.ts`) can send JSON events to an SQS queue (`AUDIT_SQS_QUEUE_URL`, region `AUDIT_SQS_REGION`) when `AUDIT_ENABLED=true`. Prod values set `AUDIT_ENABLED: "false"`, and the SQS secret is commented out in the Helm chart. Whether any route currently emits audit events was not determined (controllers read in this analysis do not call `auditService`).
