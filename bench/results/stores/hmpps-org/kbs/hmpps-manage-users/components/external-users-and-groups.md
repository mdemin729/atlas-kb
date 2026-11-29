---
title: External users and groups
summary: Routes for HMPPS Auth external (non-DPS) accounts and the groups that scope them - search, create, roles, group membership, email, enable/deactivate with reason, and group/child-group administration.
order: 60
sources:
  - server/routes/externalUser/index.ts
  - server/routes/externalUser/createRouter.ts
  - server/routes/externalUser/searchExternalUserRouter.ts
  - server/routes/externalUser/manage/detailsRouter.ts
  - server/routes/externalUser/manage/selectGroupRouter.ts
  - server/routes/externalUser/manage/deactivateReasonRouter.ts
  - server/routes/groups/index.ts
  - server/routes/groups/createRouters.ts
  - server/routes/groups/changeNameRouters.ts
  - server/routes/groups/deleteRouters.ts
  - server/routes/groups/listRouter.ts
  - server/routes/groups/detailsRouter.ts
  - server/presentation/searchExternalUser.ts
  - server/presentation/validation/groupValidation.ts
---

# External users and groups

**External users** are HMPPS Auth accounts for people who have neither a DPS (NOMIS) nor an nDelius account (`server/interfaces/hmppsUser.ts`). Two roles control who can administer them:

- `ROLE_MAINTAIN_OAUTH_USERS` is a full administrator.
- `ROLE_AUTH_GROUP_MANAGER` is a **group manager**. They can only see and change users in groups they manage. The API decides which groups those are, through the `/externalusers/me/*` endpoints.

All calls go through `ExternalUserService` and `GroupsService` to the `/externalusers` and `/groups` endpoints of hmpps-manage-users-api.

## External user routes

Mounted in `server/routes/externalUser/index.ts`.

| Path | Methods | Role (any of) | Purpose |
|---|---|---|---|
| `/create-external-user` | GET, POST | `MAINTAIN_OAUTH_USERS`, `AUTH_GROUP_MANAGER` | Create a user |
| `/search-external-users` | GET | `MAINTAIN_OAUTH_USERS`, `AUTH_GROUP_MANAGER` | Search by name, role, group, status |
| `/search-external-users/download` | GET | `MAINTAIN_OAUTH_USERS` (and `canDownload`) | `external-user-search.csv` |
| `/manage-external-users/{userId}/details` | GET | both | Details page |
| `…/select-roles` | GET, POST | both | Add roles |
| `…/roles/{role}/remove` | POST | both | Remove a role |
| `…/select-group` | GET, POST | both | Add the user to a group |
| `…/groups/{group}/remove` | POST | both | Remove the user from a group |
| `…/change-email`, `…/change-email-success` | GET, POST / GET | `MAINTAIN_OAUTH_USERS` only | Change email |
| `…/activate`, `…/deactivate` | POST | both | Enable, or disable without a reason |
| `…/deactivate/reason` | GET, POST | both | Disable with a reason |

Here `{userId}` is the external user's id (a UUID from the API), not a username.

### Creating a user

The create form (`createRouter.ts`) works like this:

- It validates the email and both names (2–50 characters).
- It **requires** a group when the administrator is a group manager. The group list comes from `GET /externalusers/me/assignable-groups`.
- The single `groupCode` is sent as `groupCodes: [code]`.
- A 400 is shown via `emailVerificationError`. A 409 is shown as "Email already exists".
- On success the page shows a link to the new user's details. The id comes from the text body of `POST /externalusers/create`.

### Search and download

- Search runs with page size 20. The role and group filter options come from `/externalusers/me/searchable-roles` and `/externalusers/me/assignable-groups`, so a group manager only sees their own groups.
- Searches are audited as `SEARCH_USER_ATTEMPT` / `SEARCH_USER_FAILURE`, the same as for DPS users.
- The CSV download fetches page 0 with size 10000 and exports `userId, username, email, enabled, locked, verified, firstName, lastName`. `canDownload` allows only `MAINTAIN_OAUTH_USERS` users who do **not** also have `AUTH_GROUP_MANAGER` (`server/presentation/searchExternalUser.ts:77`).

### Details page

The page is rendered by the shared `userDetailsGetHandler` with `canAutoEnableDisableUser = true` and `showExtraUserDetails = true`, so Enable/Disable is always shown. Groups are listed with a `showRemove` flag:

- true for every group when the administrator has `MAINTAIN_OAUTH_USERS`;
- for group managers, true only for groups in their assignable groups (`manage/detailsRouter.ts`).

### Groups, roles and deactivation

- **Add group** offers the administrator's assignable groups, minus the groups the user is already in. The API can reject the request:
  - 403 shows "user does not belong to any groups you manage";
  - 409 shows "User already belongs to that group".
- **Assignable roles** come from `GET /externalusers/{userId}/assignable-roles`. `OAUTH_ADMIN` is removed unless the administrator holds `ROLE_OAUTH_ADMIN` (`filterProtectedRoles`).
- **Deactivate with reason** (`deactivateReasonRouter.ts`) needs a reason of at least 3 characters. It sends `PUT /externalusers/{userId}/disable` with `{ reason }` and logs `DEACTIVATE_USER`. A 403 is shown as a form error.
- The plain `…/deactivate` POST calls the same endpoint with no body and logs `DISABLE_USER`. For external users, `server/views/pages/userDetails.njk` renders "Deactivate account" as a link to `…/deactivate/reason` (`canAutoEnableDisableUser` is true). The direct `…/deactivate` button is used on the DPS branch of the template.

## Group routes

Mounted in `server/routes/groups/index.ts`. Two `router.param` hooks preload data:

- `:group` loads `groupDetails` with `GET /groups/{group}`.
- `:childGroup` loads `childGroupDetails` with `GET /groups/child/{group}`.

If either lookup fails, the hook logs it and redirects to `/manage-groups` instead of showing an error.

| Path | Methods | Role (any of) | Purpose |
|---|---|---|---|
| `/manage-groups` | GET, POST | `MAINTAIN_OAUTH_USERS`, `AUTH_GROUP_MANAGER` | Pick a group from the assignable groups (POST redirects to its details) |
| `/manage-groups/create-group` | GET, POST | `MAINTAIN_OAUTH_USERS` | `POST /groups` |
| `/manage-groups/{group}` | GET | both | Details. Audited as the page view `VIEW_GROUP_DETAILS` |
| `…/change-group-name` | GET, POST | `MAINTAIN_OAUTH_USERS` | `PUT /groups/{group}` |
| `…/delete` | GET, POST | `MAINTAIN_OAUTH_USERS` | `DELETE /groups/{group}` |
| `…/create-child-group` | GET, POST | `MAINTAIN_OAUTH_USERS` | `POST /groups/child` with `parentGroupCode` |
| `…/change-child-group-name/{childGroup}` | GET, POST | `MAINTAIN_OAUTH_USERS` | `PUT /groups/child/{childGroup}` |
| `…/delete-child-group/{childGroup}` | GET, POST | `MAINTAIN_OAUTH_USERS` | `DELETE /groups/child/{childGroup}` |

Rules worth knowing:

- **Validation** (`server/presentation/validation/groupValidation.ts`):
  - group code: 2–30 characters, matching `^[0-9A-Z_]*$`;
  - group name: 4–100 characters, matching `^[0-9A-Za-z- ,.()'&]*$`.
- A 409 on create is shown as "Group code already exists". A 400 on rename shows the API's `userMessage`.
- **Delete** needs the user to type the exact group code in `confirmedGroup`. A parent group that still has `children` cannot be deleted; the user is sent back to its details with an error.
- Creating, renaming and deleting log `CREATE_GROUP`, `CHANGE_GROUP_NAME` and `DELETE_GROUP` with subject type `GROUP_CODE`. Child-group events include `parentGroupCode` in the details.

## CRS groups

CRS groups are a subset of groups, listed by `GET /groups/subset/crs`. Users with `ROLE_CONTRACT_MANAGER_VIEW_GROUP` can download their members. See [Roles, domains, allow list, CRS, bulk](admin-features.md#crs-group-member-download).
