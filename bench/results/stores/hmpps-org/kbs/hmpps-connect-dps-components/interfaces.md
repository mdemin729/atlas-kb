---
title: Interfaces
summary: What the library exports (npm package, middleware, install CLI) and which services, APIs and packages it consumes at run time.
order: 20
sources:
  - package.json
  - src/index.ts
  - src/data/componentApi/componentApiClient.ts
  - src/data/prisonApi/prisonApiClient.ts
  - src/data/allocationsApi/allocationsApiClient.ts
  - scripts/install.ts
provides:
  - kind: package
    name: "@ministryofjustice/hmpps-connect-dps-components"
    note: Express middleware for DPS header/footer components, caseload and allocation data
  - kind: cli
    name: "hmpps-connect-dps-components"
    note: npx installer that patches a hmpps-template-typescript app
consumes:
  - kind: service
    name: "hmpps-micro-frontend-components"
    note: Component API, configured via componentApiConfig
  - kind: http-endpoint
    name: "GET /components"
    note: Component API; query component=header, component=footer, library, caseloadChangeNotification; header x-user-token
  - kind: service
    name: "prison-api"
    note: Only for retrieveCaseLoadData fallback; service name inferred from README (Prison API)
  - kind: http-endpoint
    name: "GET /api/users/me/caseLoads"
    note: Prison API, query allCaseloads=true, user token
  - kind: service
    name: "allocations-api"
    note: Only for retrieveAllocationJobResponsibilities fallback; service name inferred from README
  - kind: http-endpoint
    name: "GET /prisons/{prisonId}/staff/{staffId}/job-classifications"
    note: Allocations API, system token
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "nunjucks"
  - kind: package
    name: "superagent"
  - kind: package
    name: "govuk-frontend"
    note: Peer dependency
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
    note: Host app supplies an AuthenticationClient for the allocations middleware
---

# Interfaces

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `@ministryofjustice/hmpps-connect-dps-components` | Exports `getFrontendComponents`, `retrieveCaseLoadData`, `retrieveAllocationJobResponsibilities`, `ComponentsService`, `CaseLoadService`, `AllocationService`; CJS `dist/index.cjs`, ESM `dist/index.esm.js`, types `dist/index.d.ts` | `src/index.ts`, `package.json` |
| package | assets in `dist/assets/` | Fallback Nunjucks templates and SCSS (`all`, `header-bar`, `footer`) | `src/assets/`, `package.json` (`copy:assets`) |
| cli | `hmpps-connect-dps-components` | `bin` runs `scripts/install.ts` (npm install + `git apply scripts/patch.diff`) | `package.json`, `scripts/install.ts` |
| other | `res.locals.feComponents` | `header`, `footer`, `cssIncludes`, `jsIncludes`, `sharedData?` for host templates | `src/@types/express/index.d.ts` |
| other | `res.locals.user` additions / `req.session` keys | `caseLoads`, `activeCaseLoad`, `activeCaseLoadId`, `allocationJobResponsibilities` | `src/caseLoadService.ts`, `src/allocationService.ts` |

The library exposes no HTTP endpoints, topics or data stores.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | Component API (`hmpps-micro-frontend-components`) | Base URL from host-supplied `componentApiConfig` (patch uses `COMPONENT_API_URL`); also the origin for CSP | `src/componentsService.ts`, `scripts/patch.diff` |
| http-endpoint | `GET /components` | Query `component=header&component=footer&library=<version>` and optional `caseloadChangeNotification=true`; header `x-user-token` | `src/data/componentApi/componentApiClient.ts:23` |
| service | Prison API | Config `prisonApiConfig`; the name `prison-api` is inferred, not found in code | `src/caseLoadService.ts` |
| http-endpoint | `GET /api/users/me/caseLoads` | `allCaseloads=true`, as user | `src/data/prisonApi/prisonApiClient.ts:10` |
| service | Allocations API | Config `allocationsApiConfig`; the name `allocations-api` is inferred, not found in code | `src/allocationService.ts` |
| http-endpoint | `GET /prisons/{prisonId}/staff/{staffId}/job-classifications` | System token via `AuthenticationClient`; returns `{ policies }` | `src/data/allocationsApi/allocationsApiClient.ts:11` |
| service | HMPPS Auth | Token source for system calls (through host's `AuthenticationClient`); fallback `authUrl` default `https://sign-in.hmpps.service.justice.gov.uk/auth` | `src/componentsService.ts:29` |
| package | `@ministryofjustice/hmpps-rest-client` | `RestClient`, `ApiConfig`, `asUser`, `asSystem` | `package.json` |
| package | `nunjucks` | Renders fallbacks | `src/utils/fallbacks.ts` |
| package | `superagent` | Declared runtime dependency; direct use not seen in source read | `package.json` |
| package | `govuk-frontend` | Peer dependency `>=6.2` | `package.json` |
| package | `@ministryofjustice/hmpps-auth-clients` | Dev dependency here; host must install for allocations middleware | `README.md` |
| other | Host config | `componentApiConfig`, `dpsUrl`, `prisonApiConfig`, `allocationsApiConfig`, `authenticationClient`, `logger`; host session (`req.session`) and `res.locals.user` with `token`, `authSource` | `src/middleware/*` |
