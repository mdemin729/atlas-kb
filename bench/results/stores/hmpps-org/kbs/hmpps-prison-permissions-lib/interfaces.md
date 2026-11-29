---
title: Interfaces
summary: What hmpps-prison-permissions-lib exports (npm package, guard, service, Nunjucks setup) and what it consumes (prisoner-search API, HMPPS Auth, rest-client, host app context).
order: 20
provides:
  - kind: package
    name: "@ministryofjustice/hmpps-prison-permissions-lib"
    note: Shared prisoner permission checks for HMPPS Express apps
consumes:
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: service
    name: "hmpps-prisoner-search"
    note: GET /prisoner/{prisonerNumber}; needs ROLE_VIEW_PRISONER_DATA
  - kind: http-endpoint
    name: "GET /prisoner/{prisonerNumber}"
    note: hmpps-prisoner-search, called with a system (client credentials) token
  - kind: service
    name: "hmpps-auth"
    note: Indirect, via the AuthenticationClient supplied by the host app
sources:
  - src/index.ts
  - src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts
  - src/services/permissions/PermissionsService.ts
  - src/middleware/PrisonerPermissionsGuard.ts
  - src/services/permissions/PermissionsLogger.ts
  - package.json
  - README.md
---

# Interfaces

The library has no HTTP endpoints, topics or datastores of its own. It is consumed as an npm package and calls one downstream API.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `@ministryofjustice/hmpps-prison-permissions-lib` | Published to npmjs.com (public, with provenance); CJS `dist/index.cjs`, ESM `dist/index.esm.js`, types `dist/index.d.ts` | `package.json`, `.github/workflows/pipeline.yml` |
| other | `PermissionsService` | `PermissionsService.create({ prisonerSearchConfig, authenticationClient, logger?, telemetryClient?, readOnly? })`, `getPrisonerPermissions`, `getPrisonerDetails` | `src/index.ts:2`, `src/services/permissions/PermissionsService.ts` |
| other | `prisonerPermissionsGuard` | Express middleware factory `(service, { requestDependentOn, getPrisonerNumberFunction? })`; sets `res.locals.prisonerPermissions`, `req.middleware.prisonerData`; denies with `PrisonerPermissionError` (403) | `src/middleware/PrisonerPermissionsGuard.ts` |
| other | `setupNunjucksPermissions` | Adds `isGranted` and permission enums as Nunjucks globals | `src/view/SetupNunjucksPermissions.ts` |
| other | `TelemetryClient` | Type with `trackEvent`; library emits `prisoner-permission-denied` and `prisoner-permission-requirement-upgraded-by-duplicate` | `src/types/public/telemetry/TelemetryClient.ts`, `src/services/permissions/PermissionsLogger.ts` |
| other | Permission enums, `isGranted`, `PrisonerPermissionError` | Exported via `src/types/public/**` (bundled as extra entries by Rollup, rolled into `dist/index.d.ts`); `README.md` and `readme/mocking.md` import them from the package root | `rollup.config.ts`, `src/types/public/` |

`src/index.ts` itself only re-exports `PermissionsService`, `prisonerPermissionsGuard`, `setupNunjucksPermissions` and the `TelemetryClient` type; whether every `types/public` symbol is reachable at runtime from the package root was not verified.

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `@ministryofjustice/hmpps-rest-client` | `RestClient`, `ApiConfig`, `AuthenticationClient`, `asSystem` (v2.3.0); the only runtime dependency | `package.json`, `src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts` |
| service | `hmpps-prisoner-search` | Client named `'Prisoner Search'`; URL comes from host-supplied `prisonerSearchConfig` (`ApiConfig`) | `src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts:7`, `README.md` |
| http-endpoint | `GET /prisoner/{prisonerNumber}` | Fetches `Prisoner` (`prisonerNumber`, `prisonId`, `restrictedPatient`, `supportingPrisonId`, `previousPrisonId`, `previousPrisonLeavingDate`, `lastPrisonId`, `releaseDate`) as system user | `src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts:11` |
| service | `hmpps-auth` | Not called by name; host passes an `AuthenticationClient` used for the client-credentials token. The client needs role `ROLE_VIEW_PRISONER_DATA` | `README.md`, `PermissionsService.ts:35` |
| other | Express `res.locals.user` | Host must supply `userRoles`, `caseLoads`, `activeCaseLoad`, `activeCaseLoadId`, `authSource` (e.g. from hmpps-template-typescript and hmpps-connect-dps-components middleware) | `README.md`, `src/types/internal/user/HmppsUser.ts` |
| other | `req.middleware.prisonerData` / `req.middleware.duplicatePrisonerData` | Optional host-provided prisoner data and duplicate records | `src/middleware/PrisonerPermissionsGuard.ts`, `src/@types/express/index.d.ts` |
| other | Telemetry sink | Optional `telemetryClient.trackEvent` (compatible with `@ministryofjustice/hmpps-azure-telemetry`) | `README.md`, `PermissionsLogger.ts` |

Peer-style type dependencies on `bunyan` (logger type) and `express` appear only as dev type packages in `package.json`; they are not runtime dependencies.
