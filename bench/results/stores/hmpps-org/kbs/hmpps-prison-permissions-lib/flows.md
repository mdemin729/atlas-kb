---
title: Runtime flows
summary: Sequence of a guarded request (prisoner fetch, permission calculation, 403 or pass-through) and of template permission checks.
order: 40
sources:
  - src/middleware/PrisonerPermissionsGuard.ts
  - src/services/permissions/PermissionsService.ts
  - src/data/hmppsPrisonerSearch/PrisonerSearchClient.ts
  - src/view/SetupNunjucksPermissions.ts
---

# Runtime flows

## Guarded route

```mermaid
sequenceDiagram
  participant B as Browser
  participant G as prisonerPermissionsGuard
  participant S as PermissionsService
  participant C as PrisonerSearchClient
  participant P as hmpps-prisoner-search
  participant H as Route handler
  B->>G: GET /prisoner/ABC123/page
  alt req.middleware.prisonerData missing
    G->>S: getPrisonerDetails(prisonerNumber)
    S->>C: getPrisonerDetails
    C->>P: GET /prisoner/ABC123 (system token)
    P-->>G: Prisoner
  end
  G->>S: getPrisonerPermissions(user, prisoner, requestDependentOn, duplicateRecords)
  S-->>G: PrisonerPermissions
  alt a required permission is denied
    G-->>B: next(PrisonerPermissionError 403)
  else all granted
    G->>H: res.locals.prisonerPermissions and req.middleware.prisonerData set
  end
```

Walkthrough (`src/middleware/PrisonerPermissionsGuard.ts`):

1. Prisoner data is reused from `req.middleware.prisonerData` if present; otherwise the number is taken from `req.params.prisonerNumber`, then `req.query.prisonerNumber` (or a custom `getPrisonerNumberFunction`), and fetched. If no data results, `next(Error('Could not retrieve prisoner data'))`.
2. `req.middleware.duplicatePrisonerData` (supplied by the host app) is passed as duplicate records.
3. Permissions are computed using `res.locals.user`. Denied entries from `requestDependentOn` produce `PrisonerPermissionError('Denied permissions', denied)` with `status = 403`. Denials are logged or sent to telemetry as `prisoner-permission-denied`.
4. On success, `req.middleware` gets `prisonerData` and `res.locals.prisonerPermissions` is set.

## Template or code check

`setupNunjucksPermissions(njkEnv)` adds the global `isGranted` and each permission enum as a global. Templates then call `isGranted(PrisonerMoneyPermission.read, prisonerPermissions)`; no further I/O occurs because all permissions were pre-computed in the guard.

## Duplicate-record upgrade

Within `getPrisonerPermissions`, each duplicate prisoner is evaluated read-only with `ROLE_INACTIVE_BOOKINGS` discounted, and any extra granted read permissions are merged in. If this upgrade made a required permission pass, `prisoner-permission-requirement-upgraded-by-duplicate` is emitted. See [Permissions engine](components/permissions-engine.md).
