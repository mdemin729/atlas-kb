---
title: DPS users
summary: Routes for creating, searching, downloading and managing DPS/NOMIS prison staff accounts - user types, linked accounts, roles, caseloads, email changes, restricted roles and enable/disable.
order: 50
sources:
  - server/routes/dpsUser/index.ts
  - server/routes/dpsUser/create/createUserRouter.ts
  - server/routes/dpsUser/create/createUserOptionRouter.ts
  - server/routes/dpsUser/create/createDpsUserRouter.ts
  - server/routes/dpsUser/create/createLinkedDpsUserRouter.ts
  - server/routes/dpsUser/searchDpsUserRouter.ts
  - server/routes/dpsUser/manage/detailsRouter.ts
  - server/routes/dpsUser/manage/selectRolesRouter.ts
  - server/routes/dpsUser/manage/selectCaseloadsRouter.ts
  - server/routes/dpsUser/manage/roleRemovalHandlers.ts
  - server/routes/dpsUser/manage/changeEmailAccess.ts
  - server/routes/dpsUser/manage/changeEmailRouter.ts
  - server/routes/userCommon/userDetailsHandlers.ts
  - server/middleware/route/restrictedRolesMiddleware.ts
  - server/presentation/userType.ts
  - server/presentation/searchDpsUser.ts
---

# DPS users

"DPS users" are prison staff accounts held in NOMIS. HMPPS Auth signs them in with `authSource: 'nomis'`. The routes are mounted in `server/routes/dpsUser/index.ts`, and the paths are defined under `paths.dpsUser` in `server/routes/paths.ts`. Every API call goes to the `/prisonusers`, `/linkedprisonusers` and `/users/{username}/email` endpoints of hmpps-manage-users-api, through `DpsUserService` (`server/services/dpsUserService.ts`).

## Route map

| Path | Methods | Required role (any of) | Purpose |
|---|---|---|---|
| `/create-user` | GET, POST | `ROLE_CREATE_USER` | Step 1: choose user type (`DPS_ADM`, `DPS_GEN`, `DPS_LSA`) |
| `/create-user-options` | GET, POST | `ROLE_CREATE_USER` | Step 2: "does the user have an existing account?" |
| `/create-dps-user` | GET, POST | `ROLE_CREATE_USER` | Step 3a: create a new account |
| `/create-linked-dps-user` | GET, POST | `ROLE_CREATE_USER` | Step 3b: create an account linked to an existing one |
| `/search-with-filter-dps-users` | GET | `MAINTAIN_ACCESS_ROLES`, `MAINTAIN_ACCESS_ROLES_ADMIN` | Filtered, paginated search |
| `…/user-download`, `…/lsa-download` | GET | `MAINTAIN_ACCESS_ROLES_ADMIN` | CSV exports |
| `/manage-dps-users/{userId}/details` | GET | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN` | Details page |
| `…/select-roles` | GET, POST | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN` | Add roles |
| `…/roles/{role}/remove` | POST | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN` | Remove a role |
| `…/roles/{role}/request-removal` | GET | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN` | Explains how to get a restricted role removed |
| `…/select-caseloads` | GET, POST | `MAINTAIN_ACCESS_ROLES_ADMIN` | Add caseloads |
| `…/caseloads/{caseload}/remove` | POST | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN` | Remove a caseload |
| `…/change-email`, `…/change-email-success` | GET, POST / GET | `MAINTAIN_ACCESS_ROLES`, `…_ADMIN`, plus `changeEmailAccessGuard` | Change email |
| `…/activate`, `…/deactivate` | POST | (`MAINTAIN_ACCESS_ROLES` or `…_ADMIN`) **and** `MANAGE_NOMIS_USER_ACCOUNT` | Enable or disable the account |

In this repository `{userId}` for DPS users is the NOMIS **username**. The router parameter is named `userId`, but services receive it as `username`.

The activate and deactivate routes stack two `authRoleGuardMiddleware` calls. Each call is an OR over its own list, so two in a row act as an AND (comment in `server/routes/dpsUser/index.ts:60`).

## Creation journey

```mermaid
flowchart LR
  type["/create-user<br/>pick user type"] --> opt["/create-user-options<br/>existing account?"]
  opt -->|"userExists=false"| newUser["/create-dps-user<br/>POST /prisonusers"]
  opt -->|"userExists=true"| linked["/create-linked-dps-user<br/>search, then link"]
  linked -->|"DPS_ADM"| adm["POST /linkedprisonusers/admin"]
  linked -->|"DPS_LSA"| lsa["POST /linkedprisonusers/lsa"]
  linked -->|"DPS_GEN"| gen["POST /linkedprisonusers/general"]
```

- The steps share state only through the flashed `requestBody`. If a later step has no `userType` in the flash, it redirects back to `/create-user`, so refreshing a step restarts the journey.
- A caseload must be chosen for every type except `DPS_ADM` (`showCaseloadDropdown`). For `DPS_LSA` it is called a "local admin group" (`server/presentation/userType.ts`).
- `/create-dps-user` strips forward apostrophes from names, then validates username, email and names (2–35 characters). API errors are shown as form errors:
  - 400 shows the API's `userMessage`;
  - 409 with `errorCode` 601 shows "Username already exists";
  - 409 with 602 shows "Invalid Email domain".
- `/create-linked-dps-user` takes two POST actions on the same URL. With a `searchUser` value it looks up the existing account and pre-fills its name and email. Without one it creates the link. A 409 whose message contains `already exists for this staff member` is reported against the existing username field.
- On success the router logs `CREATE_DPS_USER` or `CREATE_LINKED_DPS_USER`.

## Search and downloads

`searchDpsUserRouter` builds a `Filter` from the query string: `user`, `status` (default `ALL`), `roleCode[]`, `groupCode`, `restrictToActiveGroup` (default true), `inclusiveRoles`, `showOnlyLSAs` and `page`. `convertQuery` maps it to the API query (`nameFilter`, `caseload`, `accessRoles`, `activeCaseload`, size 20).

- The role filter offers `DPS_ADM` roles to central admins and `DPS_LSA` roles to everyone else (`RolesService.getRolesForMaintainAccessRolesUser`). Only `MAINTAIN_ACCESS_ROLES_ADMIN` users get the prison dropdown.
- Every search logs `SEARCH_USER_ATTEMPT`, plus `SEARCH_USER_FAILURE` if the API call fails.
- The URL of the results page is saved in `req.session.searchResultsUrl`, so the details page can link back to the same results.
- Download links appear only when `canDownload(user)` is true. That means `MAINTAIN_ACCESS_ROLES_ADMIN`, or `MAINTAIN_OAUTH_USERS` without `AUTH_GROUP_MANAGER` (`server/presentation/searchDpsUser.ts:169`). The links are hidden when `totalElements > DPS_SEARCH_DOWNLOAD_LINK_LIMIT` (default 20000).
- `user-search.csv` and `lsa-report.csv` are built with `@json2csv/plainjs`. The LSA report unwinds `groups`, giving one row per LSA caseload. Both go through `downloadCsv`, which audits `DOWNLOAD_REPORT_ATTEMPT` / `_FAILURE` and returns 403 or 500 as plain text.

## Details page

`detailsRouter` calls the shared `userDetailsGetHandler` (`server/routes/userCommon/userDetailsHandlers.ts`). That handler logs a `VIEW_DPS_USER` page view and renders `pages/userDetails`. The page data is fetched in parallel:

- `getDpsUser(token, username, true)`. The `true` first triggers `POST /prisonusers/{username}/email/sync`, so the page shows the email as currently held in NOMIS.
- `getRoles` (DPS roles plus `activeCaseload`), `getUserEmail` (unverified address) and `getUserCaseloads`.
- `canChangeEmail`, worked out as described below.

If the unverified email differs from the primary email, the page shows "email change in progress". The Enable/Disable controls appear only for users holding `MANAGE_NOMIS_USER_ACCOUNT` (`canAutoEnableDisableUser` is false for DPS users).

### Who may change a DPS user's email

`canChangeDpsUserEmail` in `server/routes/dpsUser/manage/changeEmailAccess.ts`:

1. `MAINTAIN_ACCESS_ROLES_ADMIN`: always allowed.
2. No `MAINTAIN_ACCESS_ROLES`, or the target's `accountType` is not `GENERAL`: not allowed.
3. Otherwise, allowed only if `GET /prisonusers/{username}/administered-by` returns `administered: true`. An error counts as false.

`changeEmailAccessGuard` applies the same rule to the change-email routes and redirects to `/authError` when it fails. The email change goes to `POST /prisonusers/{username}/email` and logs `EDIT_USER_EMAIL_ADDRESS_*` events.

### Restricted roles

`setupRestrictedRoles` (`server/middleware/route/restrictedRolesMiddleware.ts`) runs only when the **administrator** is a NOMIS user. It loads the role lists for `DPS_ADM`, `DPS_LSA` and `IMS_HIDDEN`, plus the administrator's own DPS record:

- **IMS roles** (`IMS_HIDDEN`) can never be removed in the UI. The message tells the user to contact `nisst@justice.gov.uk`.
- **Centrally managed roles** are `DPS_ADM` roles that are not also `DPS_LSA`. They are restricted only when the administrator is a local admin, which means their `administratorOfUserGroups` is non-empty. The message links to `ROLE_REMOVAL_SERVICE_NOW_LINK`.

For a restricted role, the template shows a "request removal" link (`…/roles/{role}/request-removal`) instead of a remove button. Opening that page sends the App Insights event `manageUsersRequestRemoveUserRole`.

### Roles and caseloads

- **Select roles** lists `RolesService.getAssignableRoles` minus the roles the user already has. `OAUTH_ADMIN` is filtered out unless the administrator holds `ROLE_OAUTH_ADMIN`. Roles can be added only if the target user is `active`. The page also shows the `ROLES` notification banner.
- **Remove role** treats a 400 from the API as "already removed" and still redirects (`server/routes/userCommon/roleRemovalHandlers.ts`).
- **Select caseloads** (central admins only) lists every caseload the user does not already have, then calls `POST /prisonusers/{username}/caseloads` and logs `VIEW_USER_CASELOADS` / `ADD_USER_CASELOADS`.
- **Remove caseload** calls `DELETE /prisonusers/{username}/caseloads/{caseloadId}`.

### Enable and disable

The shared `activateHandler` / `deactivateHandler` (`server/routes/userCommon/activationHandlers.ts`) call `PUT /prisonusers/{username}/enable-user` or `/disable-user`, log `ENABLE_USER` / `DISABLE_USER`, and redirect back to the details page.
