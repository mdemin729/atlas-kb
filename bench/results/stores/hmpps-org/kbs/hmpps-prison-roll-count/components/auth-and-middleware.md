---
title: Auth and middleware
summary: How sign-in, token verification, system tokens, role checks, caseload selection, audit and health checks are wired in the Express pipeline.
order: 40
sources:
  - server/app.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/populateClientToken.ts
  - server/middleware/auditPageView.ts
  - server/middleware/setUpHealthChecks.ts
  - server/data/tokenStore/redisTokenStore.ts
---

# Auth and middleware

## Sign-in

`server/middleware/setUpAuthentication.ts` configures a passport OAuth2 strategy: authorize at `${HMPPS_AUTH_EXTERNAL_URL}/oauth/authorize`, token at `${HMPPS_AUTH_URL}/oauth/token`, callback `${INGRESS_URL}/sign-in/callback`, with `AUTH_CODE_CLIENT_ID/SECRET`. The session user holds `token`, `username`, `authSource`, `userUuid`. Unauthenticated or token-verification-failed requests are redirected to `/sign-in` with `returnTo` saved in session.

## Authorisation

Only `ROLE_PRISON` is required (`authorisationMiddleware(['ROLE_PRISON'])` in `server/app.ts:50`). Individual features check finer roles, e.g. `CELL_MOVE`.

## System token

`populateClientToken` obtains a client-credentials token (`CLIENT_CREDS_CLIENT_ID/SECRET`) for the user's username, cached by a token store (Redis when enabled, otherwise in-memory). Controllers pass it as `req.middleware.clientToken` to the API client builders.

## Caseload

`ensureActiveCaseLoadSet` fills `res.locals.user.activeCaseLoad` / `activeCaseLoadId` from the user's caseloads (Prison API `GET /api/users/me/caseLoads`; `PUT /api/users/me/activeCaseLoad` to set). Every roll query is scoped to this id; recent commits restrict in/out-today views to the selected caseload.

## Audit

`auditPageView` runs for every GET before authorisation. It wraps `res.render`, sends the HTML first, then emits an audit event with `what` = `VIEW_<AUDIT_PAGE>_SUCCESS|FAILURE` (`VIEW_ATTEMPT_*` if the route set no page name via `setAuditPage`). Static assets and file-like paths are skipped. Prisoner numbers in `/prisonerImage/` URLs become the `PRISONER_ID` subject.

## Health and monitoring

`/health` aggregates `endpointHealthComponent` for each entry in `config.apis` (including `healthPath`); `/ping` is used by Kubernetes probes. Application Insights is wired via `server/utils/azureAppInsights.ts`.

## Front-end components

`getFrontendComponents` fetches shared header/footer HTML, CSS and JS from the Frontend Components API with the user's token; `COMMON_COMPONENTS_ENABLED` toggles it.
