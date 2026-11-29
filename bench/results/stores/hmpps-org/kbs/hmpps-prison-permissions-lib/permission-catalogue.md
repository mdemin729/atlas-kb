---
title: Permission catalogue
summary: The permission domain groups, permission string conventions, and how to add a new permission in hmpps-prison-permissions-lib.
order: 30
sources:
  - src/types/public/permissions/prisoner/PrisonerPermissions.ts
  - src/types/public/permissions/domains
  - src/types/internal/user/Role.ts
  - src/view/SetupNunjucksPermissions.ts
  - readme/contributing.md
---

# Permission catalogue

## Naming convention

Permissions are string enums of the form `prisoner:<thing>[:<sub-thing>]:<read|edit|delete>`, for example `prisoner:case-notes:sensitive:delete`. The `:read` suffix is significant: read-only mode allows only permissions ending `:read` (see [Permissions engine](components/permissions-engine.md)). Each enum has a matching `*PermissionPaths.ts` map from the string to its dotted location inside the `PrisonerPermissions` object (`domainGroups.<group>...`), used by `isGranted`, `setPrisonerPermission` and `upgradePermissions`.

The top-level `PrisonerBasePermission.read` = `prisoner:base-record:read` is outside any domain group.

## Domain groups and enums

| Group (`domainGroups.*`) | Enums (under `src/types/public/permissions/domains/`) | Example values |
|---|---|---|
| `person` | `CaseNotesPermission`, `CorePersonRecordPermission`, `PersonHealthAndMedicationPermission`, `PersonProtectedCharacteristicsPermission`, `PersonalRelationshipsPermission`, `XRayBodyScansPermission` | `prisoner:case-notes:read`, `prisoner:photo:edit`, `prisoner:diet:read`, `prisoner:contacts:read` |
| `personPlanAndNeeds` | `PersonCommunicationNeedsPermission` | `prisoner:language:read` |
| `prisonerSpecific` | `PersonPrisonCategoryPermission`, `PrisonerAdjudicationsPermission`, `PrisonerAlertsPermission`, `PrisonerIncentivesPermission`, `PrisonerMoneyPermission`, `PrisonerSchedulePermission`, `PrisonerSpecificRisksPermission`, `UseOfForcePermission` | `prisoner:prisoner-money:read`, `prisoner:appointment:edit` |
| `runningAPrison` | `PrisonerBaseLocationPermission`, `PrisonerMovesPermission`, `PrisonerPropertyPermission`, `PrisonerVisitsAndVisitorsPermission` | `prisoner:location-cell:edit`, `prisoner:temporary-absence:read` |
| `security` | `PathfinderPermission`, `SOCPermission` | `prisoner:pathfinder:read`, `prisoner:soc:edit` |
| `sentenceAndOffence` | `PersonSentenceCalculationPermission` | `prisoner:person-sentence-calculation:adjustments:edit` |
| `probation` | `ProbationDocumentsPermission` | `prisoner:probation-documents:read` |
| `interventions` | `PersonInterventionsPermission` | `prisoner:csip:read`, `prisoner:csip:edit` |

The union type `PrisonerPermission` (`PrisonerPermissions.ts:48`) covers all of these. Note that `PrisonerMovesPermission` and some others are registered for Nunjucks but check the enum file for the full member list.

## Roles

`Role` (`src/types/internal/user/Role.ts`) lists the DPS roles referenced by checks, such as `ROLE_GLOBAL_SEARCH`, `ROLE_INACTIVE_BOOKINGS`, `ROLE_POM`, `ROLE_CELL_MOVE`, `ROLE_CONTACTS_AUTHORISER`, the `ROLE_PF_*` Pathfinder roles and `ROLE_SOC_*` roles. Comparison ignores the `ROLE_` prefix.

## Adding a permission

Steps from `readme/contributing.md`:

1. Find or create the domain under `src/types/public/permissions/domains/...`.
2. Add the member to the domain enum and the path to its `*PermissionPaths.ts`.
3. Add a check under `src/services/permissions/checks/domains/...` with a scenarios file.
4. Add a domain test using the scenarios.
5. Optionally extend `src/contractTests/` if a consuming service will use it.
6. For a new domain or group, wire it up (`PermissionsService`, `SetupNunjucksPermissions.ts` nunjucksEnums) — TypeScript will flag gaps.

Bump version per `readme/versioning.md` (major for breaking, minor for new permissions, patch for fixes) and add a `CHANGELOG.md` entry.
