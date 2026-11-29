---
title: Roles catalogue and bulk reassignment
summary: RoleService (CRUD over OMS_ROLES, DPS vs NOMIS roles, admin-only roles) and RoleAssignmentsService, which bulk-maps users holding NOMIS roles at prisons onto DPS roles.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/RoleService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/RoleAssignmentsService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/RoleResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserRoleManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/Role.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/data/CreateRoleRequest.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/data/RoleAssignmentsSpecification.kt
---

# Roles catalogue and bulk reassignment

## Role model

Every role, NOMIS or DPS, is a row in `OMS_ROLES` (`jpa/Role.kt`):

| Field | Column | Meaning |
|---|---|---|
| `id` | `ROLE_ID` | from sequence `ROLE_ID` |
| `code` | `ROLE_CODE` | unique; the public identifier (for example `GLOBAL_SEARCH`) |
| `name`, `sequence` | `ROLE_NAME`, `ROLE_SEQ` | display name and order |
| `parent` | `PARENT_ROLE_CODE` | optional parent role (hierarchy) |
| `type` | `ROLE_TYPE` | `RoleType`: `APP`, `INST`, `COMM`, `SHG` |
| `roleFunction` | `ROLE_FUNCTION` | `UsageType` `GENERAL` or `ADMIN`. ADMIN means "admin role only", which only central admin may allocate |
| `systemData` | `SYSTEM_DATA_FLAG` | Y/N |
| `allowedCaseloads` | `LAA_GRANTED_ROLES` | restricted to `LOCAL_AUTHORITY_CODE='NWEB'` |

A **DPS role** is a role of type `APP`, assigned at the `NWEB` caseload. A **NOMIS role** (type `INST` and so on) is assigned at a prison caseload. `UserCaseload.addRole` checks that the role type matches the caseload type.

## RoleService

`service/RoleService.kt`, called from `resource/RoleResource.kt`:

- `createRole`: 409 if the code exists. The code is upper-cased, `adminRoleOnly` maps to `roleFunction`, and the parent must exist (404). Emits `NURA-role-created`.
- `updateRole`: partial update. A null field keeps its current value, **except `parentRoleCode`**: null clears the parent (`parent = updateRoleRequest.parentRoleCode?.let {…}`). Emits `NURA-role-updated`.
- `getAllRoles()` returns everything when `all-roles=true`. Otherwise `getAllDPSRoles(adminRoles)` returns `APP` roles only, and leaves out ADMIN-function roles when `admin-roles=false`.
- `deleteRole`: `deleteById`. The `usersWithRole` relation cascades ALL, so a delete also removes `USER_CASELOAD_ROLES` rows through JPA. Only `ROLE_DELETE_ROLES_ADMIN` may call it. Emits `NURA-role-deleted`.

## Bulk role endpoints

| Endpoint | What it does |
|---|---|
| `POST /users/add-roles/{roleCode}` | Body is a comma-separated username string (quotes stripped by `String.asList()` in `UserRoleManagementResource.kt:457`). Adds the role at `NWEB` for each user found. Per-user failures (for example already assigned) are logged and skipped |
| `POST /users/remove-roles/{roleCode}` | Same, for removal |
| `POST /users/reassign-roles` | `RoleAssignmentsService.updateRoleAssignments` (below) |

The `scripts/` directory has bash loops that call the per-user endpoints (`POST /users/{user}/roles/{role}?caseloadId=NWEB`, delete equivalents, caseload adds) for operators working from user/role list files. See [Development](../development.md#operational-scripts).

## RoleAssignmentsService (NOMIS → DPS migration)

`POST /users/reassign-roles` (role `MAINTAIN_ACCESS_ROLES_ADMIN`) accepts a `RoleAssignmentsSpecification`:

```json
{
  "caseloads": ["MDI", "LEI"],
  "nomisRolesToMatch": ["300"],
  "dpsRolesToAssign": ["SOME_DPS_ROLE"],
  "nomisRolesToRemove": ["300"]
}
```

Algorithm (`service/RoleAssignmentsService.kt`):

1. Resolve every role code. Any unknown code → 404 before anything changes.
2. For each caseload, find the distinct users holding any `nomisRolesToMatch` role at that caseload (`UserCaseloadRoleRepository.findAllByIdCaseloadAndIdRoleId`).
3. For each user, and for each DPS role to assign: `addRole(role, NWEB)`, then, **inside the same loop**, remove every `nomisRolesToRemove` role at the caseload. Exceptions are counted, not thrown.
4. Return a `RoleAssignmentStats` per caseload (`numMatchedUsers`, `numAssignRoleSucceeded/Failed`, `numUnassignRoleSucceeded/Failed`) and emit telemetry event `UpdateRoleAssignment`.

Non-obvious consequences of step 3:

- If `dpsRolesToAssign` is empty, nothing is removed either, because removal sits inside the assignment loop.
- With more than one DPS role, the removal is attempted again for each extra DPS role. The repeats fail with "not assigned" and are counted in `numUnassignRoleFailed`.
- `addRole` at `NWEB` fails if the user does not already have the `NWEB` caseload. Unlike `UserService.addRoleToUser`, this path does not add it automatically.
