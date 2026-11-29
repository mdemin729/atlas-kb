---
title: Architecture
summary: Context, module structure, key design decisions and directory layout of the hmpps-prison-permissions-lib npm library.
order: 10
sources:
  - package.json
  - rollup.config.ts
  - src/index.ts
  - src/services/permissions/PermissionsService.ts
  - src/middleware/PrisonerPermissionsGuard.ts
  - src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts
  - readme/contributing.md
---

# Architecture

`@ministryofjustice/hmpps-prison-permissions-lib` is an in-process TypeScript library, not a deployable service. Consuming HMPPS Node/Express apps embed it to decide, per user and per prisoner, which permissions (read, edit, delete…) are granted.

## Context

```mermaid
flowchart LR
  user["Prison staff user (browser)"]
  subgraph app["Consuming HMPPS Express app"]
    routes["Routes + prisonerPermissionsGuard"]
    views["Nunjucks templates (isGranted)"]
    lib["hmpps-prison-permissions-lib"]
  end
  auth["HMPPS Auth (client credentials token)"]
  ps["hmpps-prisoner-search API"]
  tel["Telemetry provider (TelemetryClient)"]
  user --> routes
  routes --> lib
  views --> lib
  lib -->|"GET /prisoner/{prisonerNumber}"| ps
  lib -->|"token via AuthenticationClient"| auth
  lib -->|"trackEvent"| tel
```

The library never talks to HMPPS Auth directly; it receives an `AuthenticationClient` from the host app and `@ministryofjustice/hmpps-rest-client` uses it to get a system token. User roles and case loads are expected on `res.locals.user` (populated by the host app, see `README.md`).

## Modules

```mermaid
flowchart TD
  index["src/index.ts (public exports)"]
  guard["middleware/PrisonerPermissionsGuard"]
  svc["services/permissions/PermissionsService"]
  cond["PrisonerPermissionConditions.getPermissionStatus"]
  utils["utils/PermissionCheckUtils + PermissionUtils"]
  checks["checks/baseCheck + checks/domains/*"]
  client["data/hmppsPrisonerSearch/PrisonerSearchClient"]
  logger["PermissionsLogger"]
  types["types/public + types/internal"]
  view["view/SetupNunjucksPermissions"]
  index --> guard
  index --> svc
  index --> view
  guard --> svc
  svc --> checks
  svc --> client
  svc --> logger
  checks --> utils
  utils --> cond
  checks --> types
  view --> types
```

Details of the evaluation engine are in [Permissions engine](components/permissions-engine.md); the permission vocabulary is in [Permission catalogue](permission-catalogue.md).

## Key design decisions

- **Centralised, shared logic.** There is no central permissions service (`README.md`), so every service runs the same rules locally to agree on access.
- **Base check + domain check.** Every permission first requires the "base check" (prison user, caseload, restricted patient, released, transferring); domain checks layer extra roles or overriding conditions on top via `matchBaseCheckAnd` (`src/services/permissions/utils/PermissionCheckUtils.ts`).
- **All permissions computed eagerly.** `PermissionsService.calculatePrisonerPermissions` evaluates every permission into a nested `PrisonerPermissions` object (grouped by `domainGroups`), so templates and code just look up booleans with `isGranted`.
- **Duplicate-record upgrade.** Policy gives the highest READ access across duplicate prisoner records; the guard reads them from `req.middleware.duplicatePrisonerData` to avoid a dependency on the person-record API (comment in `src/middleware/PrisonerPermissionsGuard.ts`).
- **Dual CJS/ESM bundle.** Rollup bundles `src/index.ts` plus `src/types/**` to `dist/index.cjs` and `dist/index.esm.js`, with declarations rolled up from `dist/types/public/**` into `dist/index.d.ts`; only `types/public` is exposed in typings (`rollup.config.ts`). Runtime dependency `@ministryofjustice/hmpps-rest-client` is external.
- **Contract tests** under `src/contractTests/` pin behaviour that specific consuming UIs (Prisoner Profile, Contacts UI) rely on.

## Directory layout

| Path | Purpose |
|---|---|
| `src/index.ts` | Public runtime exports |
| `src/middleware/` | Express guard |
| `src/services/permissions/` | `PermissionsService`, logger, condition evaluation, utils |
| `src/services/permissions/checks/baseCheck/` | Default access rules and status functions |
| `src/services/permissions/checks/domains/` | Per-domain permission checks and scenario fixtures |
| `src/data/hmppsPrisonerSearch/` | Prisoner Search REST client and `Prisoner` type |
| `src/types/public/` | Permission enums, path maps, `isGranted`, error and telemetry types |
| `src/types/internal/` | `HmppsUser`, `Role`, `PermissionCheckStatus`, context |
| `src/view/` | Nunjucks integration |
| `src/contractTests/` | Consumer contract tests |
| `readme/` | Contributing, mocking, publishing, versioning docs |
