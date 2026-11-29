---
title: Roles, email domains, allow list, CRS groups and bulk role changes
summary: The administrative feature areas besides user management - role catalogue maintenance, external email domains, the environment allow list, CRS group member downloads, and the bulk role addition wizard.
order: 70
sources:
  - server/routes/roles/index.ts
  - server/routes/roles/listRouter.ts
  - server/routes/roles/createRouter.ts
  - server/presentation/roles.ts
  - server/presentation/validation/roleValidation.ts
  - server/routes/emailDomains/index.ts
  - server/presentation/validation/emailDomainValidation.ts
  - server/routes/userAllowList/index.ts
  - server/routes/userAllowList/addUserRouter.ts
  - server/routes/userAllowList/searchUserAllowListRouter.ts
  - server/routes/userAllowList/manage/editUserRouter.ts
  - server/utils/manageUserAllowListHelper.ts
  - server/routes/crsGroups/selectionRouter.ts
  - server/routes/bulkUserRoles/createRouter.ts
  - server/routes/bulkUserRoles/listRouter.ts
  - server/routes/bulkUserRoles/downloadRouter.ts
  - server/presentation/validation/bulkUserRolesValidation.ts
---

# Roles, email domains, allow list, CRS groups and bulk role changes

This page covers every feature area apart from DPS users, external users and groups. Each area has its own router directory under `server/routes/`, its own role and its own menu tile.

## Roles catalogue (`server/routes/roles/`)

| Path | Role (any of) | API |
|---|---|---|
| `/manage-roles` | `ROLES_ADMIN`, `VIEW_ADMINISTRABLE_USER_ROLES` | `GET /roles/paged` (roleName, roleCode, adminTypes, size 20) |
| `/manage-roles/{role}` | `ROLES_ADMIN`, `VIEW_ADMINISTRABLE_USER_ROLES` | Role preloaded by `router.param('role')` via `GET /roles/{roleCode}`. If the lookup fails, the user is redirected to the list |
| `/manage-roles/create-role` | `ROLES_ADMIN` | `POST /roles` |
| `…/change-role-name` | `ROLES_ADMIN` | `PUT /roles/{roleCode}` |
| `…/change-role-description` | `ROLES_ADMIN` | `PUT /roles/{roleCode}/description` |
| `…/change-role-admin-type` | `ROLES_ADMIN` | `PUT /roles/{roleCode}/admintype` |

**Admin types** (`server/presentation/roles.ts`) say which kind of administrator may assign a role:

| Key | Display name | Can be removed once set? |
|---|---|---|
| `EXT_ADM` | External Administrators | No |
| `DPS_LSA` | DPS Local System Administrators (LSA) | Yes |
| `DPS_ADM` | DPS Central Admin | No |

The change-admin-type form disables the checkboxes for admin types that are already set and cannot be removed (`adminTypeItemsDisablingImmutable`). The hidden type `IMS_HIDDEN` is used elsewhere, for role lookups only (see [DPS users](dps-users.md#restricted-roles)).

**Validation** (`server/presentation/validation/roleValidation.ts`):

| Field | Rule |
|---|---|
| Role code | 2–30 characters of `[0-9A-Z_]` |
| Role name | 4–100 characters of `[0-9A-Za-z- ,.()'&]` |
| Description | Optional, at most 1024 characters, newlines allowed |
| Admin type | At least one |

Before the role code is sent, `RolesService.createRole` upper-cases it and strips any `ROLE_` prefix. Creating a role logs `CREATE_ROLE`; changing its name, description or admin type logs `UPDATE_ROLE`.

## Email domains (`server/routes/emailDomains/`)

Only `ROLE_MAINTAIN_EMAIL_DOMAINS` can use these pages. They maintain the list of email domains allowed for external user accounts, and call `GET/POST /email-domains` and `GET/DELETE /email-domains/{id}`.

| Path | Purpose |
|---|---|
| `/email-domains` | List the domains |
| `/create-email-domain` | Add a domain. Name 6–100 characters, description 2–200 characters (`emailDomainValidation.ts`) |
| `/delete-email-domain/{id}` | Confirm and delete |

Changes are audited as `CREATE_EMAIL_DOMAIN` / `DELETE_EMAIL_DOMAIN` with subject type `EMAIL_DOMAIN_ID`.

## Environment allow list (`server/routes/userAllowList/`)

The allow list controls which users may access a **non-production** environment. All of its pages require `ROLE_MANAGE_USER_ALLOW_LIST`.

The feature switch is `MANAGE_USER_ALLOW_LIST_ENABLED`. It is enabled in stage and preprod (`helm_deploy/values-stage.yaml`, `helm_deploy/values-preprod.yaml`) but not in dev or prod. The switch only controls whether the two menu tiles appear (`MenuService.manageAllowlistRolePredicate`). The routes stay registered, so a user with the role can still reach them by URL.

`MANAGE_USER_ALLOW_LIST_ENVIRONMENT_LABEL` supplies the environment name used in page titles ("Search the stage allow list").

| Path | Purpose |
|---|---|
| `/user-allow-list` | Filter by `user`, `status` (default `ALL`) and `userType` (`DIGITAL` or `GENERAL`). Page size is `MANAGE_USER_ALLOW_LIST_PAGE_SIZE` (default 20) |
| `/user-allow-list/download` | `user-allowlist-search.csv`. The link is offered only when the number of results is at most `MANAGE_USER_ALLOW_LIST_DOWNLOAD_LIMIT` (default 20000) |
| `/user-allow-list/add` | Add a user. Duplicates are rejected using `usernameExists`, which treats a 404 as "does not exist" |
| `/user-allow-list/{username}/view`, `/edit` | View a user, or change their access period and reason with `PATCH /users/allowlist/{id}` |

When a user is added:

- A `DIGITAL` user is always saved with `accessPeriod: 'NO_RESTRICTION'` and `reason: 'Digital user'`.
- Other users default to `ONE_MONTH`, and need a reason and an approving manager.

The template filter `toAllowListExpiry` shows any expiry more than 12 months away as "No restriction". Events are audited as `ADD_ALLOW_LIST_USER` / `UPDATE_ALLOW_LIST_USER`.

## CRS group member download

The CRS pages live in `server/routes/crsGroups/` and require `ROLE_CONTRACT_MANAGER_VIEW_GROUP`.

- `/crs-group-selection` lists the groups returned by `GET /groups/subset/crs`.
- With `?group=CODE`, the page checks that the code is one of those groups and then counts the members with `GET /externalusers/crsgroup/{groupCode}`. The download button appears only when the group has at least one member. An unknown or unauthorised code shows an error message.
- `/crs-group-selection/download?group=CODE` returns `crs-group-members.csv` with the columns `email, enabled, firstName, lastName, lastLoggedIn, inactiveReason`.

## Bulk role additions (`server/routes/bulkUserRoles/`)

Every route requires `ROLE_MANAGE_USER_BULK_JOBS`. The UI is a wizard that gathers a request; the bulk job itself runs in hmpps-manage-users-api. This UI only submits the job and later shows its progress and results.

### Create wizard: `/change-roles-in-bulk`

```mermaid
stateDiagram-v2
  [*] --> JiraReference: GET /change-roles-in-bulk
  JiraReference --> SelectRoles: POST jira-reference
  SelectRoles --> UploadUsers: POST select-roles
  UploadUsers --> Summary: POST upload-users valid csv
  UploadUsers --> UploadUsers: CsvValidationError
  JiraReference --> Summary: all inputs already present
  SelectRoles --> Summary: all inputs already present
  Summary --> Confirmation: POST submit ok
  Summary --> Summary: API error, flash Internal Server Error
  Confirmation --> [*]
```

- **State** is kept in `req.session.bulkUserRolesRequest`: `jiraReference`, `roles`, `totalNumberOfUsers`, and `usersFile` (filename plus base64 data). Once every input is present, each step goes straight back to the summary, which makes the summary's "change" links work. The session object is deleted after a successful submit.
- **Roles**: the options come from `GET /externalusers/me/searchable-roles`. The user must pick between 1 and `MAX_BULK_ROLES_SELECTION` roles (default 5), and every value must be one of the offered options (`bulkUserRolesValidation.ts`).
- **Upload**: `multer` keeps the file in memory, with a 10 MB limit and one file only. Because the form is multipart, `csrfProtection` runs after multer (see [Request pipeline](request-pipeline.md#csrf-setupcsrfts)). The CSV must have a single `userId` column and at least one row (see [API client and services](api-client-and-services.md#bulk-csv-validation)).
- **Submit** logs `SUBMIT_BULK_USER_ROLE_ADDITIONS_ATTEMPT` with subject type `JIRA_REFERENCE`, then sends `POST /bulk-jobs/user-role-additions` as multipart. If the call fails it logs `…_FAILURE` and returns to the summary with an error.

### Viewing jobs: `/view-bulk-role-changes`

| Path | Behaviour |
|---|---|
| `/requests` | Paged list (size 20, optional `keyword` sent as `search`). Audited as the page view `VIEW_BULK_USER_ROLE_ADDITIONS_LIST`. An API error is shown in the page ("API responded with: …") instead of being thrown |
| `/requests/{id}` | Job details. Audited as `VIEW_BULK_USER_ROLE_ADDITIONS_DETAILS` |
| `/requests/{id}/download` | Passes on the CSV and its headers from `GET /bulk-jobs/user-role-additions/{id}/download`. The response is **always HTTP 200**: on error it returns `bulk-roles-assignments-{id}-ERROR.json` containing `{ message }`, so the browser download completes and the page does not break. Audited as `DOWNLOAD_BULK_USER_ROLE_ADDITIONS_CSV_ATTEMPT` / `_FAILURE` |
