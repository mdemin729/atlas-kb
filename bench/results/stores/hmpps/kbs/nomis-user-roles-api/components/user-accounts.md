---
title: User accounts (UserService)
summary: How UserService creates and links general/admin/local-admin NOMIS accounts, manages caseloads and roles, locks/unlocks, changes passwords and authenticates, plus error-code mapping.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserPersonDetail.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/UserCaseload.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/Staff.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserAccountResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserCaseloadManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource/UserRoleManagementResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/config/NomisUserRolesApiExceptionHandler.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/config/OracleSha1PasswordEncoder.kt
---

# User accounts (UserService)

`service/UserService.kt` holds almost all of the service's business logic. It is a class-level `@Transactional` Spring service called by five controllers: `UserResource`, `MeResource`, `UserAccountResource`, `UserManagementResource`, `UserCaseloadManagementResource` and the per-user part of `UserRoleManagementResource`. This page covers writes and single-user reads. Filtered search is in [User search](user-search.md).

## Account model in brief

A **staff member** (`Staff`, table `STAFF_MEMBERS`) can own up to two **user accounts** (`UserPersonDetail`, table `STAFF_USER_ACCOUNTS`), one of each `UsageType`:

- `GENERAL`: the day-to-day account, with a default (working) prison caseload.
- `ADMIN`: an administrator account. It gets the central admin caseload `CADM_I` as default if that caseload exists. A *local admin* is an ADMIN account that also administers a local admin authority (user group).

`Staff.generalAccount()` / `adminAccount()` enforce the limit of one of each. Usernames are upper-cased on creation. See [Data model](../data-model.md) for the tables.

## Account creation and linking

| Operation | Staff record | Account type | Caseloads added | Extra |
|---|---|---|---|---|
| `createGeneralUser` | new | GENERAL | `NWEB` (if present) + `defaultCaseloadId` (must exist; set as working caseload) | joins user groups linked to that caseload |
| `linkGeneralAccount` | existing (owner of `linkedUsername`) | GENERAL | same | same |
| `createAdminUser` / `linkAdminAccount` | new / existing | ADMIN | `NWEB` + `CADM_I` (default) | none |
| `createLocalAdminUser` / `linkLocalAdminAccount` | new / existing | ADMIN | `NWEB` + `CADM_I` | becomes administrator (`LAA_ADMINISTRATORS`) of every user group linked to `localAdminGroup` |

Every variant runs the same sequence:

1. `checkIfAccountAlreadyExists`: 409 if the upper-cased username already exists.
2. Build the staff member: new names are upper-cased, status `ACTIVE`, and one email is added. 409 if the staff member already has an account of that type.
3. Build the `UserPersonDetail` and caseloads, then `saveAndFlush`.
4. `createSchemaUser`: `oms_utils.create_user(username, generatePassword(), profile)` with profile `TAG_GENERAL` or `TAG_ADMIN`, then `oms_utils.expire_password(username)`. The account is therefore created with a random password that is already expired. `service/PasswordGenerator.kt` generates it.
5. Emit telemetry, for example `NURA-general-user-created` or `NURA-link-admin-user`.

The database flush (step 3) happens before the schema user is created (step 4), both in one transaction. Oracle DDL usually commits implicitly. Whether `oms_utils.create_user` runs in an autonomous transaction, and so how a partial failure would roll back, cannot be determined from this repository.

## Caseload management

The caseload operations live on `UserPersonDetail` (`jpa/UserPersonDetail.kt`):

- `addCaseload` throws `CaseloadAlreadyExistsException` (409) on duplicates. For a **GENERAL** user and any caseload other than `NWEB`, it also adds the user to every user group (`LOCAL_ADMIN_AUTHORITIES`) linked to that caseload through `LAA_CASELOADS`. An inactive membership is reactivated rather than duplicated.
- `removeCaseload` removes the `USER_ACCESSIBLE_CASELOADS` row together with its roles (orphan removal). For GENERAL users it **deactivates** the related `LAA_GENERAL_USERS` memberships (`active=false`, `expiryDate=today`) rather than deleting them. This changed in commit `25ea7b6` (HAAR-5893).
- `setDefaultCaseload` sets `WORKING_CASELOAD_ID`. The user must already have that caseload, otherwise 404.
- `getCaseloads` (and `GET /me/caseloads`) hides `NWEB`.

## Role assignment to a user

`addRoleToUser`, `addRolesToUser` and `removeRoleFromUser` use the caseload `NWEB` unless `caseloadId` is passed:

- If the caseload is `NWEB` and the user doesn't have it yet, `setupCaseloadForUser` adds it first.
- `UserCaseload.addRole` rejects duplicates (409, `UserRoleAlreadyExistsException`). It also rejects a role whose `ROLE_TYPE` differs from the caseload's `CASELOAD_TYPE` (400, `InvalidRoleAssignmentException`). In practice: `APP` roles go on `NWEB`, and `INST` roles go on prison caseloads.
- Assigning `OAUTH_ADMIN` requires the caller to hold `ROLE_OAUTH_ADMIN` (403 otherwise).
- The bulk variants `addRoleToUsers` and `removeRoleFromUsers` skip unknown usernames, catch errors per user and log them, and return details only for the users found.

## Account status and passwords

| Method | Database effect | Notes |
|---|---|---|
| `lockUser` | `oms_utils.lock_user` | 404 if the user is unknown |
| `unlockUser` | `oms_utils.unlock_user` + `STAFF_MEMBERS.STATUS = 'ACTIVE'` | Reactivates the staff member too |
| `changePassword` | `oms_utils.change_user_password` | Oracle errors `20001` → `PasswordValidationException` (400, errorCode 1002). `20087` → `ReusedPasswordException` (400, errorCode 1001) (`changePasswordWithValidation`) |
| `recordLogonDate` | `oms_utils.record_logon_date` | Runs only if `feature.record-logon-date=true` (set in all Helm environments); otherwise does nothing |
| `authenticateUser` | reads `SYS.USER$.SPARE4` | `OracleSha1PasswordEncoder.matches`: the salt is characters 42–62 of `S:<40 hex hash><20 hex salt>`, compared in constant time |
| `updateEmail` | replaces all `INTERNET_ADDRESSES` email rows for the staff member | `Staff.setEmail` clears and adds one |
| `updateStaffName` | upper-cases and sets first/last name | |
| `deleteUser` | JPA delete + `oms_utils.drop_user` | Endpoint hidden from OpenAPI |

`Staff.primaryEmail()` prefers an address containing `justice.gov.uk` and falls back to the first one.

## Errors

`config/NomisUserRolesApiExceptionHandler.kt` turns exceptions into an `ErrorResponse` (`status`, `errorCode`, `userMessage`, `developerMessage`):

| Exception | HTTP |
|---|---|
| `UserNotFoundException`, `StaffNotFoundException`, `UserRoleNotFoundException`, `CaseloadNotFoundException`, `NoResourceFoundException` | 404 |
| `UserAlreadyExistsException`, `UserRoleAlreadyExistsException`, `CaseloadAlreadyExistsException` | 409 |
| `InvalidRoleAssignmentException`, `PasswordTooShortException`, validation / type mismatch / missing parameter | 400 (errorCode `1000` for basic validation) |
| `ReusedPasswordException` / `PasswordValidationException` | 400 with errorCode `1001` / `1002` |
| `AccessDeniedException`, `ForbiddenRoleAssignmentException` | 403 |
| `UnauthorisedException` (failed `/authenticate`) | 401 |
| anything else | 500 |

## Telemetry events

Each mutation emits a custom event that includes `admin` (the caller's username): `NURA-general-user-created`, `NURA-link-general-user`, `NURA-admin-user-created`, `NURA-link-admin-user`, `NURA-local-admin-user-created`, `NURA-link-local-admin-user`, `NURA-change-email`, `NURA-change-staff-name`, `NURA-drop-user`, `NURA-record-logon-date`, `NURA-lock-user`, `NURA-unlock-user`, `NURA-change-password`, `NURA-set-default-caseload`, `NURA-add-caseload`, `NURA-remove-caseload`, `NURA-add-role-to-user`, `NURA-remove-role-from-user`.

Related: [Flows](../flows.md) has sequence diagrams for account creation and authentication.
