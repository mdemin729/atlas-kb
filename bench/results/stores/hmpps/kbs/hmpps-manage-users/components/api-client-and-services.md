---
title: API client and services
summary: How ManageUsersApiClient wraps hmpps-manage-users-api with user tokens, which domain services sit on top of it, the generated OpenAPI types, and the audit service.
order: 40
sources:
  - server/data/manageUsersApiClient.ts
  - server/data/index.ts
  - server/data/redisClient.ts
  - server/services/index.ts
  - server/services/dpsUserService.ts
  - server/services/externalUserService.ts
  - server/services/rolesService.ts
  - server/services/groupsService.ts
  - server/services/userAllowListService.ts
  - server/services/bulkUserRolesService.ts
  - server/services/menuService.ts
  - server/@types/manageUsersApiClient/index.d.ts
  - generate-api-types.sh
  - server/routes/audit.ts
---

# API client and services

All business data comes from `hmpps-manage-users-api`. This repository has one client class for it, `ManageUsersApiClient`, plus a set of thin services. Routers call the services and never call the client directly.

## Layers

```mermaid
flowchart LR
  routers["Routers<br/>server/routes/*"] --> svc["Domain services<br/>server/services/*"]
  routers --> auditSvc["AuditService<br/>hmpps-audit-client"]
  svc --> client["ManageUsersApiClient<br/>extends RestClient"]
  client -->|"asUser(token)"| api["hmpps-manage-users-api"]
  auditSvc -->|"SQS SendMessage"| queue["Audit SQS queue"]
  types["manageUsersApiClient types<br/>generated from OpenAPI"] -.-> client
  types -.-> svc
```

## ManageUsersApiClient

`server/data/manageUsersApiClient.ts` extends `RestClient` from `@ministryofjustice/hmpps-rest-client`, named `'Manage Users API'` and configured from `config.apis.manageUsersApi`: URL, timeouts and an `AgentConfig`.

- **User tokens everywhere.** Every method passes `asUser(token)`. The application makes no system-token calls. `dataAccess()` creates an `AuthenticationClient` (`server/data/index.ts`), but no service uses it.
- **Raw responses** are used where the API returns text or a file:
  - `createExternalUser` returns the new user id from the body or text;
  - `changeDpsEmail` returns `response.text`;
  - `downloadBulkUserRoleAdditionsJobCsv` returns the full superagent `Response` so the router can stream the CSV.
- **Multipart upload.** `createBulkUserRoleAdditionsJob` posts two files: `bulkJobDetails` (a JSON buffer named `bulkJobDetails.json`) and `userCsv` (the uploaded file).
- **404 tolerance.** `getUserEmail` installs an `errorHandler` that turns a 404 into `{ username, email: '', verified: false }`.
- **Query shaping.** `userSearch` turns the `group` and `role` filters into arrays (`toStringArray`). `dpsUserSearch` defaults to `size = 20, page = 0`. `getRoles` sends `adminTypes`.
- `currentUser` (`GET /users/me`) and `currentRoles` (`GET /users/me/roles`) exist, but nothing outside the tests calls them.

The full endpoint inventory is in [Interfaces](../interfaces.md#hmpps-manage-users-api-endpoints).

### Generated types

`generate-api-types.sh` runs `npx openapi-typescript https://manage-users-api-dev.hmpps.service.justice.gov.uk/v3/api-docs` and writes the output to `server/@types/manageUsersApi/index.d.ts`. Hand-written aliases such as `PrisonUserDetails`, `ExternalUser`, `Role` and `BulkUserRoleAdditionsRequest` live in `server/@types/manageUsersApiClient/index.d.ts` as `components['schemas'][...]`. Code imports them from the path alias `manageUsersApiClient`. When the API changes, regenerate the types and then add or adjust the aliases.

## Services

`server/services/index.ts` builds every service with the same client instance. The resulting `Services` type is passed to all routers.

| Service | File | Notable behaviour |
|---|---|---|
| `menuService` | `menuService.ts`, `menuTiles.ts` | Picks home-page tiles by role (see [Authorisation](../authorisation.md)). Shows the `DPSMENU` banner only for `MAINTAIN_ACCESS_ROLES` / `MAINTAIN_ACCESS_ROLES_ADMIN` users |
| `dpsUserService` | `dpsUserService.ts` | `getDpsUser(token, username, syncEmail)` first calls `POST /prisonusers/{username}/email/sync` when `syncEmail` is true (the details page does this). `createLinkedDpsUser` sends the request to `/linkedprisonusers/admin`, `/lsa` or `/general` depending on `userType` (`DPS_ADM`, `DPS_LSA`, otherwise general). `isAdministeredBy` returns `administered` from `/administered-by` |
| `externalUserService` | `externalUserService.ts` | `getAssignableRoles` removes `OAUTH_ADMIN` unless the admin has `ROLE_OAUTH_ADMIN` (`filterProtectedRoles`). `disableUser` sends no body and `deactivateUser` sends `{ reason }` to the same `PUT …/disable` |
| `rolesService` | `rolesService.ts` | `getRolesForMaintainAccessRolesUser` lists `DPS_ADM` roles for central admins and `DPS_LSA` roles for everyone else. `createRole` upper-cases and trims the code, strips a leading `ROLE_`, and turns `adminType` into an array |
| `groupsService` | `groupsService.ts` | Groups, child groups (`parentGroupCode` added), CRS subset |
| `emailDomainsService` | `emailDomainsService.ts` | CRUD over `/email-domains` |
| `userAllowListService` | `userAllowListService.ts` | `usernameExists` treats a 404 from `GET /users/allowlist/{username}` as false |
| `bulkUserRolesService` | `bulkUserRolesService.ts` | Local CSV validation (below) and job submission, listing, details and download |
| `userService` | `userService.ts` | `getUserEmail` only |
| `paginationService` | `paginationService.ts` | Builds GOV.UK pagination view models from `totalElements`, page and size |
| `auditService` | `@ministryofjustice/hmpps-audit-client` | `AuditServiceFactory.createInstance<string, SubjectType>(config.sqs.audit, logger)` |

### Bulk CSV validation

`BulkUserRolesService.countAndValidateUsersCsv` parses the upload with `csv-parser` before anything is sent to the API. Each failure throws a `CsvValidationError`, which the router shows as a form error:

| Rule | Error message |
|---|---|
| A file must be present | `file is required but was null` |
| The filename must end with `.csv` | `csv file is required` |
| The header must be exactly one column, `userId` | `csv file should contain single column with header "userId"` |
| Every row needs a non-blank `userId` | `each row must contain a non null non empty userId` |
| There must be at least one row | `csv must contain at least 1 row` |

If the file passes, the method returns the row count. The summary page uses it to show "total assignments" (users × roles).

## Auditing

Event and page names are defined in `server/routes/audit.ts`:

- `Page` holds page-view names, for example `VIEW_DPS_USER`, `VIEW_EXTERNAL_USER`, `VIEW_GROUP_DETAILS` and `VIEW_BULK_USER_ROLE_ADDITIONS_DETAILS`. They are logged with `auditService.logPageView`.
- `EventType` holds action names, for example `CREATE_DPS_USER`, `ADD_USER_ROLES`, `REMOVE_USER_CASELOAD`, `DELETE_GROUP`, `SEARCH_USER_ATTEMPT` / `_FAILURE`, `DOWNLOAD_REPORT_ATTEMPT` / `_FAILURE`, `SUBMIT_BULK_USER_ROLE_ADDITIONS_ATTEMPT` / `_FAILURE` and `EDIT_USER_EMAIL_ADDRESS_ATTEMPT` / `_SUCCESS` / `_FAILURE`.
- `SubjectType` extends the library's own types with `EMAIL_DOMAIN_ID`, `GROUP_CODE`, `ROLE_CODE`, `JIRA_REFERENCE` and `BULK_USER_ROLES_ADDITIONS_JOB_ID`.

For actions that can fail, the code logs an "attempt" event before calling the API, plus a "failure" (or "success") event afterwards. The events share a `correlationId` from `crypto.randomUUID()`. Examples are the downloads (`server/middleware/route/downloadMiddleware.ts`), email changes (`server/routes/userCommon/changeEmailHandlers.ts`) and DPS search (`searchDpsUserRouter.ts`). Simple mutations log a single event after the API call succeeds, for example `CREATE_DPS_USER` and `DELETE_GROUP`.

Auditing is turned on with `AUDIT_ENABLED`. When it is off, the library is configured with `enabled: false`. What the library does in that mode, such as logging locally or dropping events, is not determined from this repository.

`server/utils/azureAppInsights.ts` also declares a telemetry event enum (`manageUsersRequestRemoveUserRole`). This is separate from SQS auditing.
