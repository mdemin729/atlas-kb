---
title: Authorisation and roles
summary: Which HMPPS Auth roles unlock which menu tiles and routes, how authRoleGuardMiddleware checks the JWT, and the extra in-handler rules (download, email change, protected OAUTH_ADMIN).
order: 80
sources:
  - server/interfaces/authRole.ts
  - server/interfaces/hmppsUser.ts
  - server/middleware/route/authRoleGuardMiddleware.ts
  - server/services/menuService.ts
  - server/presentation/searchDpsUser.ts
  - server/presentation/searchExternalUser.ts
  - server/presentation/userAllowList.ts
  - server/routes/dpsUser/manage/changeEmailAccess.ts
---

# Authorisation and roles

Being signed in is not enough to use anything in this application. Every feature also checks the administrator's HMPPS Auth roles, which are read from the `authorities` claim of the access token. hmpps-manage-users-api checks the same user token again, so the API remains the final authority. The UI checks exist to hide features and to redirect users early.

## How checks are made

| Mechanism | Where | Behaviour |
|---|---|---|
| `authRoleGuardMiddleware(roles)` | `server/middleware/route/authRoleGuardMiddleware.ts` | Decodes the JWT on every call and passes if the user holds **any** of `roles` (full `ROLE_…` names). Otherwise it logs an error and redirects to `/authError`. An empty list always passes. Two guards chained on one route mean AND |
| `hasRole(user, role)` | `server/interfaces/hmppsUser.ts:68` | Checks `res.locals.user.userRoles`, which `setUpCurrentUser` fills with the role names minus `ROLE_`, by adding the prefix back |
| `filterProtectedRoles` | `server/interfaces/hmppsUser.ts:74` | Removes `OAUTH_ADMIN` from assignable-role lists unless the admin holds `ROLE_OAUTH_ADMIN` |
| `canDownload` checks | `server/presentation/searchDpsUser.ts:169`, `searchExternalUser.ts:77`, `userAllowList.ts:68` | Applied inside `downloadCsv`. A failed check returns a plain-text 403 and logs `DOWNLOAD_REPORT_FAILURE` |
| `canChangeDpsUserEmail` | `server/routes/dpsUser/manage/changeEmailAccess.ts` | Central admins may always change a DPS user's email. LSAs may change it only for a `GENERAL` account they administer (`/administered-by`) |
| `MenuService.getTiles` | `server/services/menuService.ts` | Picks the home-page tiles from the user's roles, sorted by `order` and with duplicates removed |

When the API itself returns a 401 or 403 that a router does not handle, `errorHandler` sends the user to `/sign-out` (see [Request pipeline](components/request-pipeline.md#error-handling-servererrorhandlerts)).

## Role → feature matrix

Role names are the values of `AuthRole` in `server/interfaces/authRole.ts`.

| Role | Menu tiles | Main routes |
|---|---|---|
| `ROLE_MAINTAIN_ACCESS_ROLES` (LSA) | Search for a DPS user | DPS search, details, add/remove roles, remove caseloads, change email (with restrictions) |
| `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN` (central admin) | Search for a DPS user | Everything LSAs can do, plus add caseloads, DPS CSV downloads, the prison filter, any email change and all `DPS_ADM` roles |
| `ROLE_MANAGE_NOMIS_USER_ACCOUNT` | — | Required in addition to one of the two roles above for DPS `activate` / `deactivate`. Also shows Enable/Disable on DPS details |
| `ROLE_CREATE_USER` | Create a DPS user | `/create-user` … `/create-linked-dps-user` |
| `ROLE_MAINTAIN_EMAIL_DOMAINS` | Manage Email Domains | `/email-domains`, create, delete |
| `ROLE_MAINTAIN_OAUTH_USERS` | Search for / Create an external user, View the groups I administer, Create a group | All external-user and group routes, external CSV download, change external email |
| `ROLE_AUTH_GROUP_MANAGER` | Search for / Create an external user, View the groups I administer | External users only within their own groups. Must pick a group when creating a user. No downloads, group creation, renaming or deletion |
| `ROLE_OAUTH_ADMIN` | — | Allows `OAUTH_ADMIN` to be assigned to other users |
| `ROLE_ROLES_ADMIN` | View roles, Create a role | `/manage-roles` and all role edits |
| `ROLE_VIEW_ADMINISTRABLE_USER_ROLES` | View roles | `/manage-roles` list and details, read-only |
| `ROLE_MANAGE_USER_ALLOW_LIST` | Search / Add to the allow list (only when `MANAGE_USER_ALLOW_LIST_ENABLED`) | `/user-allow-list/*` |
| `ROLE_CONTRACT_MANAGER_VIEW_GROUP` | Download CRS Group members | `/crs-group-selection`, `/crs-group-selection/download` |
| `ROLE_MANAGE_USER_BULK_JOBS` | Change user roles in bulk, View bulk role changes | `/change-roles-in-bulk/*`, `/view-bulk-role-changes/*` |

Only users holding `MAINTAIN_ACCESS_ROLES` or `MAINTAIN_ACCESS_ROLES_ADMIN` get the `DPSMENU` notification banner on the menu (`MenuService.getBannerMessage`).

## Gotchas

- `ROLE_MAINTAIN_OAUTH_USERS` and `ROLE_AUTH_GROUP_MANAGER` together act as the *weaker* role for downloads. `canDownload` requires `MAINTAIN_OAUTH_USERS` **without** `AUTH_GROUP_MANAGER`.
- The guard decodes the raw JWT, while `hasRole` uses the trimmed `userRoles`. Both read the same `authorities` claim, so they agree. A new check should use the full `AuthRole` value with either one.
- Restricted roles are a presentation rule, not an authorisation rule. A restricted role has no remove button, but the remove POST route has no extra check of its own (see [DPS users](components/dps-users.md#restricted-roles)). Whether the API blocks the removal is not determined from this repository.
