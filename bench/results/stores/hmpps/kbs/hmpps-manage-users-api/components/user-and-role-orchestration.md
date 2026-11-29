---
title: User and role orchestration services
summary: Service layer - cross-source user lookup order, role writes to both NOMIS and external-users, DPS and external user lifecycle, and email checks.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/RolesService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/UserSearchService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/prison/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/prison/UserRolesService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/prison/SyncService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/external/UserService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/external/VerifyEmailService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/service/auth/UserAllowlistService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/AuthSource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/model/GenericUser.kt
---

# User and role orchestration services

The `service/` package holds the business rules. Most of them decide **which upstream(s)** to call and how to merge or check the results. The HTTP mechanics live in the [adapters](upstream-adapters.md).

| Package | Main classes (bean name) | Scope |
|---|---|---|
| `service/` | `UserService`, `RolesService`, `UserSearchService` (`"UserSearchService"`), `NotificationBannerService`, `EmailHelper` | Combine all sources |
| `service/external` | `UserService` (`"ExternalUserService"`), `UserSearchService`, `UserRolesService`, `UserGroupService`, `GroupsService`, `EmailDomainService`, `VerifyEmailService`, `VerifyEmailDomainService` | External (`auth` source) users, held by hmpps-external-users-api |
| `service/prison` | `UserService` (`"PrisonUserService"`), `UserRolesService` (`"PrisonUserRolesService"`), `UserCaseloadService`, `ReferenceDataService`, `SyncService` | NOMIS/DPS users, held by nomis-user-roles-api |
| `service/auth` | `UserAllowlistService` (`"UserAllowListService"`) | HMPPS Auth user allowlist (a pass-through) |
| `service/bulkjob` | see [Bulk role jobs](bulk-role-jobs.md) | |

There is no `service/delius` package. Delius logic (role mapping, username guard) sits in `adapter/delius/UserApiService.kt`.

## Auth sources and the unified user

`AuthSource` (`model/AuthSource.kt`) has the values `auth` ("External"), `azuread`, `delius`, `nomis` ("DPS") and `none`. The values are lower case because they match the strings used by HMPPS Auth. Each source-specific model (`ExternalUser`, `PrisonUserBasicDetails`, `AzureUser`, `DeliusUser`) has a `toGenericUser()`, and `GenericUser` (`model/GenericUser.kt`) is the merged shape returned by `GET /users/{username}`.

## Cross-source lookup (`service/UserService.kt`)

| Method | Behaviour |
|---|---|
| `findUserByUsername` | `findMasterUserBasicDetails` tries external users → NOMIS basic details → Azure → Delius, then **always** calls HMPPS Auth `GET /api/user/{username}/{source}` to get the Auth `uuid` |
| `findUserByUsernameWithAuthSource` | Uses the token's `authSource` to call only the matching source (used by `/users/me`). If nothing is found the controller returns just `{username, authSource}` |
| `findUserEmail` | HMPPS Auth `authEmail` first. If Auth has no email, uses the source system's email and calls Auth `findUserIdByUsernameAndSource`. The comment says this is to "save back to auth", mirroring how Auth behaves |
| `findRolesByUsername` | First non-null of: external roles → NOMIS roles → Azure roles → Delius mapped roles with `ROLE_` stripped. Uses `getIgnoreError`, so upstream failures are treated as "not in this source" |
| `usersHaveIMSRole` | Removes duplicates, keeps order, pages in memory, then looks up each user on the page with the `IfPresent` variants (only 404 = absent) and checks for `IMS_USER` |
| `updateMyActiveCaseload` | Fetches the caller's caseloads from NOMIS `/me/caseloads`. Sets the default caseload with the **service** token only if the requested id is in that list (case-insensitive), otherwise throws `AccessDeniedException` |

The upstream adapters skip calls that cannot match (no `@` for NOMIS/Delius, UUID only for Azure), so each fallback step is cheap.

## Roles kept in two systems (`service/RolesService.kt`)

Role definitions live in hmpps-external-users-api. DPS roles also live in NOMIS. `RolesService` keeps the two in step:

- **Create**: if the admin types include `DPS_ADM` or `DPS_LSA`, create the role in NOMIS first, then always in external-users.
- **Rename**: read the role from external-users. If it is a DPS role, rename it in NOMIS too.
- **Change admin type**: if the change moves between "DPS_ADM only" and "includes DPS_LSA", update NOMIS `adminRoleOnly`. If a non-DPS role becomes a DPS role, create it in NOMIS. Then always update external-users.
- Description changes and all reads go to external-users only.

`AdminType` (`model/AdminType.kt`): `DPS_LSA`, `DPS_ADM`, `EXT_ADM`, `IMS_HIDDEN`.

`prison/UserRolesService.getUserRoles` returns NOMIS roles, but replaces each role's name with the name held in external-users (roles with `DPS_ADM`), sorted by name.

## Prison (DPS) user lifecycle (`service/prison/UserService.kt`)

- **Create** (`POST /prisonusers`): check the email domain with external-users `GET /validate/email-domain`. If it fails, throw `HmppsValidationException`. Then create the NOMIS account by `UserType` (`DPS_ADM` → admin account, `DPS_GEN` → general account with default caseload, `DPS_LSA` → local-admin account with `localAdminGroup`). Finally send the initial-password email (Auth `/api/new-token` + Notify, event prefix `DPSUserCreate`).
- **Linked accounts** (`/linkedprisonusers/*`): link through NOMIS, then email the new account if NOMIS returned a `primaryEmail` (`DPLinkUserCreate`).
- **Change email**: the NOMIS user must exist. If called by a local administrator, the target must be a `GENERAL` account that this administrator manages (otherwise `AccessDeniedException`). Then Auth `recognised`, verification email, and Auth `PUT /api/prisonuser/{username}/email`. The new email is stored in **HMPPS Auth**, not NOMIS.
- **Name search** (`GET /prisonusers?firstName&lastName`): takes users from NOMIS, then uses HMPPS Auth's (possibly verified) emails where present.
- **Email sync** (`SyncService`): copies the NOMIS email into Auth with the caller's token.

## External user lifecycle (`service/external/UserService.kt`)

- **Create**: format and check the email (`VerifyEmailService.validateEmailAddress`), create the user in external-users, and optionally sync to Auth. Then email an initial-password link. The support link comes from the HMPPS Auth service `contact` for `book-a-secure-move-ui` if the user is in a `PECS*` group, otherwise `prison-staff-hub`.
- **Enable**: enable, re-read the user, optionally sync, send the "enabled" email, and record the `ExternalUserEnabled` telemetry event.
- **Disable**: disable with a `DeactivateReason`, optionally sync.
- **Amend email**: if the user already has a password, send a verification email, and the username changes to the new email when the old username was an email. If not, update directly and resend the initial-password email (`ExternalUserAmend`).
- "Optionally sync" means calling HMPPS Auth `/api/externaluser/sync/*` only when `hmpps-auth.sync-user` is `true`. The default in `application.yml` is `false`, and the Helm values do not override it.

### Email checks (`VerifyEmailService`)

`validateEmailAddress` rejects, with a reason code: `blank`, `maxlength` (>240), `format`, `firstlast`, `together` (`.@` / `@.`), `at` (more than one `@`), `white`, `characters` (outside `[0-9A-Za-z@.'_\-+]`), `domain` (not allowed by external-users), and `gsi` (`*.gsi.gov.uk`). `confirmUsernameValidForUpdate` rejects a new email that is already another user's username (`duplicate`) and records `ExternalUserChangeUsername`.

## Pass-through services

`UserSearchService` (`GET /users/search` → Auth `/api/user/search`), `UserAllowlistService` (→ Auth `/api/user/allowlist`) and most of `service/external` (groups, email domains, user roles/groups) delegate directly to one adapter. `NotificationBannerService` returns configured text for `ROLES`, `DPSMENU` or `EMPTY`.
