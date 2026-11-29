---
title: Middleware and services
summary: Behaviour of getFrontendComponents, retrieveCaseLoadData and retrieveAllocationJobResponsibilities, their options, session caching and the three REST clients.
order: 20
sources:
  - src/componentsService.ts
  - src/caseLoadService.ts
  - src/allocationService.ts
  - src/middleware/getFrontendComponents.ts
  - src/data/componentApi/componentApiClient.ts
  - src/data/prisonApi/prisonApiClient.ts
  - src/data/allocationsApi/allocationsApiClient.ts
  - src/@types/express/index.d.ts
---

# Middleware and services

Each middleware in `src/middleware/` is a thin wrapper that calls `XService.create(...)` and returns the service's `RequestHandler`. The services can also be used directly (exported from `src/index.ts`).

## getFrontendComponents / ComponentsService

Creates a handler that sets `res.locals.feComponents` (`header`, `footer`, `cssIncludes`, `jsIncludes`, optional `sharedData`).

Decision order inside the handler (`src/componentsService.ts:69`):

1. No `res.locals.user` → fallback components with `user = null` (stripped-down header, e.g. `/autherror`).
2. `useFallbacksByDefault` → fallbacks, no API call.
3. Otherwise call Component API with the user's `token`. On success set HTML and merge CSS/JS lists from header and footer; add `sharedData = meta` when `includeSharedData`; then `updateCsp`.
4. Any exception → log error and use fallbacks. `next()` is always called without an error.

Options (`FrontendComponentRequestOptions`) and defaults:

| Option | Default | Effect |
|---|---|---|
| `includeSharedData` | `false` | Expose the API `meta` as `feComponents.sharedData` |
| `caseloadChangeNotification` | `false` | Adds `caseloadChangeNotification=true` to the API query |
| `useFallbacksByDefault` | `false` | Skip the API call |
| `updateContentSecurityPolicy` | `true` | Use directives from `meta.cspDirectives`; when false use built-in fallback directives |
| `authUrl` | `https://sign-in.hmpps.service.justice.gov.uk/auth` | Used in fallback templates |
| `supportUrl` | `https://www.smartsurvey.co.uk/s/43EWY0/` | Used in fallback templates |
| `environmentName` | none | Tag in fallback header |

Note that `updateCsp` is still called when `updateContentSecurityPolicy` is false, with the fallback directives.

## Component API client

`ComponentApiClient.getComponents` issues `GET /components?component=header&component=footer&library=<version>` (plus `&caseloadChangeNotification=true`), with header `x-user-token: <user token>` (`src/data/componentApi/componentApiClient.ts:19`). The response has `header`, `footer` (each `html`, `css[]`, `javascript[]`) and `meta` (`SharedData`: `caseLoads`, `activeCaseLoad`, `services`, `allocationJobResponsibilities`, `cspDirectives`).

## retrieveCaseLoadData / CaseLoadService

Requires `req.session` (throws otherwise). For prison users (`authSource === 'nomis'`) with a token:

- If `feComponents.sharedData` exists, copy `caseLoads`, `activeCaseLoad`, `activeCaseLoadId` into `req.session`.
- If `req.session.caseLoads` is still empty, call Prison API `GET /api/users/me/caseLoads?allCaseloads=true` as the user (`asUser(token)`), drop caseloads of `type === 'APP'`, pick the one with `currentlyActive`.
- Copy `caseLoads`, `activeCaseLoad`, `activeCaseLoadId` onto `res.locals.user`.
- Errors are passed to `next(error)` (unlike the components middleware).

## retrieveAllocationJobResponsibilities / AllocationService

Must run after `retrieveCaseLoadData`. Requires `req.session` and `res.locals.user.token`, else throws. For prison users: take `sharedData.allocationJobResponsibilities` into `req.session` if present; if absent from the session, call Allocations API `GET /prisons/{activeCaseLoadId}/staff/{userId}/job-classifications` using a system token (`asSystem()`, via the supplied `AuthenticationClient` from `@ministryofjustice/hmpps-auth-clients`), then store `policies`. Value is placed in `res.locals.user.allocationJobResponsibilities` (`KEY_WORKER`, `PERSONAL_OFFICER`).

## Session and locals typing

`src/@types/express/index.d.ts` augments `Express.SessionData` (`caseLoads`, `activeCaseLoad`, `activeCaseLoadId`, `allocationJobResponsibilities`), `Locals.user: HmppsUser` and `Locals.feComponents`.

Because session data is cached, a caseload change within a session is only picked up when the components middleware ran on that request and `includeSharedData` is true; otherwise the cached session value is reused.
