---
title: Permissions engine
summary: How PermissionsService, the base check, status functions and domain checks compute permissions, including read-only mode and duplicate-record upgrades.
order: 20
sources:
  - src/services/permissions/PermissionsService.ts
  - src/services/permissions/PrisonerPermissionConditions.ts
  - src/services/permissions/utils/PermissionCheckUtils.ts
  - src/services/permissions/utils/PermissionUtils.ts
  - src/services/permissions/checks/baseCheck/status/BaseCheckStatus.ts
  - src/services/permissions/PermissionsLogger.ts
  - src/middleware/PrisonerPermissionsGuard.ts
---

# Permissions engine

## PermissionsService

`PermissionsService.create({ prisonerSearchConfig, authenticationClient, logger = console, telemetryClient?, readOnly = false })` is the only way to build one (private constructor, `src/services/permissions/PermissionsService.ts:35`). It exposes:

- `getPrisonerPermissions({ user, prisoner, requestDependentOn, duplicateRecords = [] })` returns a `PrisonerPermissions` object.
- `getPrisonerDetails(prisonerNumber)` fetches a prisoner via `PrisonerSearchClient`.

`calculatePrisonerPermissions` builds a `PrisonerPermissionsContext` (user, prisoner, `baseCheckStatus`, `requestDependentOn`, logger, `readOnly`) and runs every check: `prisoner:base-record:read` plus eight `domainGroups` (interventions, person, personPlanAndNeeds, prisonerSpecific, probation, runningAPrison, security, sentenceAndOffence).

## Condition evaluation

`getPermissionStatus` (`src/services/permissions/PrisonerPermissionConditions.ts:26`) returns a `PermissionCheckStatus` by working through, in order:

1. `user.authSource !== 'nomis'` gives `NOT_PRISON_USER` (only NOMIS prison users can pass).
2. `allRolesRequired` / `atLeastOneRoleRequiredFrom` not met gives `ROLE_NOT_PRESENT`.
3. `overridingCondition`, if defined, decides the result.
4. `prisoner.restrictedPatient` runs `ifRestrictedPatient`.
5. `prisonId === 'OUT'` (released) runs `ifReleasedPrisoner`.
6. `prisonId === 'TRN'` (transferring) runs `ifTransferringPrisoner`.
7. Prison not in user's `caseLoads` runs `ifPrisonNotInCaseload`.
8. Otherwise `ifPrisonInCaseload`.

### Base check defaults (`src/services/permissions/checks/baseCheck/status/`)

| Situation | Granted when |
|---|---|
| Restricted patient | User is `ROLE_POM` with `supportingPrisonId` in their caseloads, or has `ROLE_INACTIVE_BOOKINGS` |
| Released | `ROLE_INACTIVE_BOOKINGS` |
| Transferring | `ROLE_GLOBAL_SEARCH` or `ROLE_INACTIVE_BOOKINGS` |
| Not in caseload | `ROLE_GLOBAL_SEARCH` |
| In caseload | always OK |

Role comparison strips the `ROLE_` prefix (`normaliseRoleText` in `PermissionUtils.ts`).

## Domain checks

Each domain check calls `matchBaseCheckAnd(additionalConditions)` which merges extra conditions over `baseCheckConditions`. The result passes only if the context's `baseCheckStatus` is OK **and** the merged status is OK. Example: `SensitiveCaseNotesReadCheck` adds `atLeastOneRoleRequiredFrom: [PomUser, ViewSensitiveCaseNotes, AddSensitiveCaseNotes]`. `checkWith(context)` wraps a check into `{ [permission]: boolean }` so a domain function can spread results together (`CaseNotesCheck.ts`).

Helpers in `PermissionUtils.ts` include `checkTimeBasedAccessPostTransfer` (access for a window after a prisoner leaves a user's prison), `wasReleasedWithinThreeYears`, `upgradePermissions` and `setPrisonerPermission`.

## Read-only mode

If `readOnly` is true (service-wide option, or forced for duplicate records), any permission whose name does not end in `:read` yields status `READ_ONLY` and is denied.

## Duplicate records

`upgradePermissionsFromDuplicateRecords` recomputes permissions per duplicate prisoner with `readOnly: true`, without logging, and with `ROLE_INACTIVE_BOOKINGS` removed from the user (so released-record access cannot expose active records outside the caseload). Any permission not granted on the main record but granted on a duplicate is set to true via `upgradePermissions`.

## Logging and telemetry

`PermissionsLogger` only logs permissions listed in `requestDependentOn` and not OK. With a `telemetryClient` it calls `trackEvent`:

- `prisoner-permission-denied` (username, prisonerNumber, activeCaseLoad, permissionChecked, status)
- `prisoner-permission-requirement-upgraded-by-duplicate` (adds duplicatePrisonerNumbers)

Without one it writes `logger.info`.

## Guard

`prisonerPermissionsGuard(service, { requestDependentOn, getPrisonerNumberFunction? })` throws at setup time if `requestDependentOn` is empty. The per-request behaviour is described in [Flows](../flows.md).
