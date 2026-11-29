---
title: Interfaces
summary: Everything crossing the hmpps-manage-users boundary - its browser routes and health endpoints, and the hmpps-manage-users-api, HMPPS Auth, token verification, Redis and audit SQS calls it makes.
order: 20
sources:
  - server/routes/paths.ts
  - server/middleware/setUpAuthentication.ts
  - server/middleware/setUpHealthChecks.ts
  - server/data/manageUsersApiClient.ts
  - server/data/index.ts
  - server/services/index.ts
  - server/config.ts
  - helm_deploy/hmpps-manage-users/values.yaml
  - helm_deploy/values-prod.yaml
  - package.json
provides:
  - kind: service
    name: "hmpps-manage-users"
    note: Helm release / container ghcr.io/ministryofjustice/hmpps-manage-users, port 3000
  - kind: http-endpoint
    name: "GET /health"
    note: Health including manage-users-api, hmpps-auth and token-verification-api pings
  - kind: http-endpoint
    name: "GET /info"
  - kind: http-endpoint
    name: "GET /ping"
    note: Liveness and readiness probe
  - kind: http-endpoint
    name: "GET /sign-in"
  - kind: http-endpoint
    name: "GET /sign-in/callback"
    note: OAuth2 redirect_uri registered with HMPPS Auth
  - kind: http-endpoint
    name: "GET /sign-out"
  - kind: http-endpoint
    name: "GET /switch-account"
    note: Only when SWITCH_ACCOUNT_ENABLED=true
  - kind: http-endpoint
    name: "GET /"
    note: Role-based menu
  - kind: http-endpoint
    name: "GET /search-with-filter-dps-users"
  - kind: http-endpoint
    name: "GET /manage-dps-users/{userId}/details"
    note: DPS user details page, a common deep-link target
  - kind: http-endpoint
    name: "GET /create-user"
  - kind: http-endpoint
    name: "GET /search-external-users"
  - kind: http-endpoint
    name: "GET /manage-external-users/{userId}/details"
  - kind: http-endpoint
    name: "GET /create-external-user"
  - kind: http-endpoint
    name: "GET /manage-groups"
  - kind: http-endpoint
    name: "GET /manage-roles"
  - kind: http-endpoint
    name: "GET /email-domains"
  - kind: http-endpoint
    name: "GET /user-allow-list"
  - kind: http-endpoint
    name: "GET /crs-group-selection"
  - kind: http-endpoint
    name: "GET /change-roles-in-bulk"
  - kind: http-endpoint
    name: "GET /view-bulk-role-changes/requests"
consumes:
  - kind: service
    name: "hmpps-manage-users-api"
    note: MANAGE_USERS_API_URL, e.g. manage-users-api.hmpps.service.justice.gov.uk
  - kind: service
    name: "hmpps-auth"
    note: HMPPS_AUTH_URL, e.g. sign-in.hmpps.service.justice.gov.uk/auth
  - kind: service
    name: "token-verification-api"
    note: TOKEN_VERIFICATION_API_URL
  - kind: service
    name: "hmpps-audit-api"
    note: Receives audit events via SQS (hmpps-audit-client)
  - kind: datastore
    name: "hmpps-redis"
    note: Session store and token store; k8s secret hmpps-redis
  - kind: http-endpoint
    name: "GET /oauth/authorize"
    note: HMPPS Auth, browser redirect
  - kind: http-endpoint
    name: "POST /oauth/token"
    note: HMPPS Auth authorization-code exchange
  - kind: http-endpoint
    name: "DELETE /token/self"
    note: token-verification-api, on switch-account
  - kind: http-endpoint
    name: "GET /health/ping"
  - kind: http-endpoint
    name: "POST /bulk-jobs/user-role-additions"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions/{id}"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions/{id}/download"
  - kind: http-endpoint
    name: "GET /email-domains"
  - kind: http-endpoint
    name: "POST /email-domains"
  - kind: http-endpoint
    name: "GET /email-domains/{id}"
  - kind: http-endpoint
    name: "DELETE /email-domains/{id}"
  - kind: http-endpoint
    name: "POST /externalusers/create"
  - kind: http-endpoint
    name: "GET /externalusers/crsgroup/{groupCode}"
  - kind: http-endpoint
    name: "GET /externalusers/id/{userId}"
  - kind: http-endpoint
    name: "GET /externalusers/me/assignable-groups"
  - kind: http-endpoint
    name: "GET /externalusers/me/searchable-roles"
  - kind: http-endpoint
    name: "GET /externalusers/search"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/assignable-roles"
  - kind: http-endpoint
    name: "PUT /externalusers/{userId}/disable"
  - kind: http-endpoint
    name: "PUT /externalusers/{userId}/enable"
  - kind: http-endpoint
    name: "POST /externalusers/{userId}/email"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/groups"
  - kind: http-endpoint
    name: "PUT /externalusers/{userId}/groups/{group}"
  - kind: http-endpoint
    name: "DELETE /externalusers/{userId}/groups/{group}"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/roles"
  - kind: http-endpoint
    name: "POST /externalusers/{userId}/roles"
  - kind: http-endpoint
    name: "DELETE /externalusers/{userId}/roles/{role}"
  - kind: http-endpoint
    name: "POST /groups"
  - kind: http-endpoint
    name: "GET /groups/{group}"
  - kind: http-endpoint
    name: "PUT /groups/{group}"
  - kind: http-endpoint
    name: "DELETE /groups/{group}"
  - kind: http-endpoint
    name: "POST /groups/child"
  - kind: http-endpoint
    name: "GET /groups/child/{group}"
  - kind: http-endpoint
    name: "PUT /groups/child/{group}"
  - kind: http-endpoint
    name: "DELETE /groups/child/{group}"
  - kind: http-endpoint
    name: "GET /groups/subset/crs"
  - kind: http-endpoint
    name: "POST /linkedprisonusers/admin"
  - kind: http-endpoint
    name: "POST /linkedprisonusers/general"
  - kind: http-endpoint
    name: "POST /linkedprisonusers/lsa"
  - kind: http-endpoint
    name: "GET /notification/banner/{notificationType}"
  - kind: http-endpoint
    name: "POST /prisonusers"
  - kind: http-endpoint
    name: "GET /prisonusers/search"
  - kind: http-endpoint
    name: "GET /prisonusers/download"
  - kind: http-endpoint
    name: "GET /prisonusers/download/admins"
  - kind: http-endpoint
    name: "GET /prisonusers/reference-data/caseloads"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/details"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/administered-by"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/caseloads"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/caseloads"
  - kind: http-endpoint
    name: "DELETE /prisonusers/{username}/caseloads/{caseloadId}"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/roles"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/roles"
  - kind: http-endpoint
    name: "DELETE /prisonusers/{username}/roles/{roleCode}"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/email"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/email/sync"
  - kind: http-endpoint
    name: "PUT /prisonusers/{username}/enable-user"
  - kind: http-endpoint
    name: "PUT /prisonusers/{username}/disable-user"
  - kind: http-endpoint
    name: "GET /roles"
  - kind: http-endpoint
    name: "POST /roles"
  - kind: http-endpoint
    name: "GET /roles/paged"
  - kind: http-endpoint
    name: "GET /roles/{roleCode}"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/admintype"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/description"
  - kind: http-endpoint
    name: "GET /users/allowlist"
  - kind: http-endpoint
    name: "POST /users/allowlist"
  - kind: http-endpoint
    name: "GET /users/allowlist/{username}"
  - kind: http-endpoint
    name: "PATCH /users/allowlist/{id}"
  - kind: http-endpoint
    name: "GET /users/me/caseloads"
  - kind: http-endpoint
    name: "GET /users/{username}/email"
  - kind: package
    name: "@ministryofjustice/hmpps-audit-client"
  - kind: package
    name: "@ministryofjustice/hmpps-auth-clients"
  - kind: package
    name: "@ministryofjustice/hmpps-rest-client"
  - kind: package
    name: "@ministryofjustice/hmpps-monitoring"
  - kind: package
    name: "@ministryofjustice/hmpps-azure-telemetry"
  - kind: package
    name: "@ministryofjustice/frontend"
  - kind: package
    name: "govuk-frontend"
  - kind: package
    name: "express"
  - kind: package
    name: "passport-oauth2"
---

# Interfaces

hmpps-manage-users is a browser-facing UI. What it **provides** are web pages (HTML and CSV downloads) plus the standard HMPPS health endpoints. It publishes no API, topic or package. What it **consumes** is mainly `hmpps-manage-users-api`. Every data call in `server/data/manageUsersApiClient.ts` goes there, sent with the signed-in user's token (`asUser(token)`).

## Provides

### Platform and authentication endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-manage-users` | Helm release and image `ghcr.io/ministryofjustice/hmpps-manage-users`, port 3000, product id `DPS017`. Hosts: `manage-users.hmpps.service.justice.gov.uk` (prod), `manage-users-preprod…`, `manage-users-stage…`, `manage-users-dev…` | `helm_deploy/hmpps-manage-users/values.yaml`, `helm_deploy/values-*.yaml` |
| http-endpoint | `GET /health` | Aggregated health. One component per entry in `config.apis` (`hmppsAuth`, `tokenVerification`, `manageUsersApi`), each pinging `/health/ping` | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /info` | Build and git info | `server/middleware/setUpHealthChecks.ts` |
| http-endpoint | `GET /ping` | Liveness/readiness probe | `server/middleware/setUpHealthChecks.ts`, `helm_deploy/hmpps-manage-users/values.yaml` |
| http-endpoint | `GET /sign-in`, `GET /sign-in/callback` | Passport OAuth2 against HMPPS Auth. The callback URL is `${INGRESS_URL}/sign-in/callback` | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `GET /sign-out` | Destroys the session and redirects to `${HMPPS_AUTH_EXTERNAL_URL}/sign-out` | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `GET /switch-account` | Revokes the token and restarts sign-in. Only when `SWITCH_ACCOUNT_ENABLED=true` | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `/account-details`, `/terms` | Redirect to the HMPPS Auth pages of the same name | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `GET /autherror` | 401 page | `server/middleware/setUpAuthentication.ts` |

### Feature pages

All paths are defined in `server/routes/paths.ts`. Form pages accept GET and POST. "POST" alone means a form action with no page of its own.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /` | Menu of tiles filtered by the user's roles | `server/routes/menuRouter.ts` |
| http-endpoint | `/create-user`, `/create-user-options`, `/create-dps-user`, `/create-linked-dps-user` | DPS user creation journey | `server/routes/dpsUser/index.ts` |
| http-endpoint | `GET /search-with-filter-dps-users` (+ `/user-download`, `/lsa-download`) | DPS user search and CSV downloads | `server/routes/dpsUser/searchDpsUserRouter.ts` |
| http-endpoint | `/manage-dps-users/{userId}/details`, `/select-roles`, `/roles/{role}/remove` (POST), `/roles/{role}/request-removal`, `/select-caseloads`, `/caseloads/{caseload}/remove`, `/change-email`, `/change-email-success`, `/activate` (POST), `/deactivate` (POST) | Manage one DPS user | `server/routes/dpsUser/index.ts` |
| http-endpoint | `/create-external-user`, `/search-external-users` (+ `/download`) | External user creation and search | `server/routes/externalUser/index.ts` |
| http-endpoint | `/manage-external-users/{userId}/details`, `/select-roles`, `/roles/{role}/remove`, `/select-group`, `/groups/{group}/remove`, `/change-email`, `/change-email-success`, `/activate`, `/deactivate`, `/deactivate/reason` | Manage one external user | `server/routes/externalUser/index.ts` |
| http-endpoint | `/manage-groups`, `/manage-groups/create-group`, `/manage-groups/{group}`, `…/change-group-name`, `…/delete`, `…/create-child-group`, `…/change-child-group-name/{childGroup}`, `…/delete-child-group/{childGroup}` | Group administration | `server/routes/groups/index.ts` |
| http-endpoint | `/manage-roles`, `/manage-roles/create-role`, `/manage-roles/{role}`, `…/change-role-name`, `…/change-role-description`, `…/change-role-admin-type` | Role administration | `server/routes/roles/index.ts` |
| http-endpoint | `/email-domains`, `/create-email-domain`, `/delete-email-domain/{id}` | Email domain allow list for external users | `server/routes/emailDomains/index.ts` |
| http-endpoint | `/user-allow-list`, `/user-allow-list/add`, `/user-allow-list/download`, `/user-allow-list/{username}/view`, `/user-allow-list/{username}/edit` | Environment access allow list | `server/routes/userAllowList/index.ts` |
| http-endpoint | `GET /crs-group-selection`, `GET /crs-group-selection/download` | CRS group member CSV | `server/routes/crsGroups/index.ts` |
| http-endpoint | `/change-roles-in-bulk` (+ `/jira-reference`, `/select-roles`, `/upload-users`, `/summary`, `/submit`) | Bulk role addition wizard | `server/routes/bulkUserRoles/createRouter.ts` |
| http-endpoint | `/view-bulk-role-changes/requests`, `/requests/{id}`, `/requests/{id}/download` | Bulk job list, details and result CSV | `server/routes/bulkUserRoles/index.ts` |

## Consumes

### Services, datastores and queues

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-manage-users-api` | All user, role, group, domain, allow-list and bulk-job data. URL `MANAGE_USERS_API_URL` (prod `https://manage-users-api.hmpps.service.justice.gov.uk`). Timeouts `MANAGE_USERS_API_TIMEOUT_RESPONSE`/`_DEADLINE` (default 5000 ms) | `server/data/manageUsersApiClient.ts`, `server/config.ts`, `helm_deploy/values-prod.yaml` |
| service | `hmpps-auth` | OAuth2 authorization-code login, sign-out, account details, terms. Internal `HMPPS_AUTH_URL` and browser-facing `HMPPS_AUTH_EXTERNAL_URL` | `server/middleware/setUpAuthentication.ts`, `server/config.ts` |
| service | `token-verification-api` | `VerificationClient.verifyToken` on every authenticated request when `TOKEN_VERIFICATION_ENABLED=true`. `DELETE /token/self` on switch-account. The verify path is defined inside `@ministryofjustice/hmpps-auth-clients`, not in this repo | `server/middleware/setUpAuthentication.ts` |
| service | `hmpps-audit-api` (via SQS) | `AuditService` sends events to the queue at `AUDIT_SQS_QUEUE_URL` (region `AUDIT_SQS_REGION`, service name `AUDIT_SERVICE_NAME=hmpps-manage-users`). The queue URL comes from the k8s secret `sqs-hmpps-audit-secret`. That the queue is drained by `hmpps-audit-api` is inferred from `docker-compose.yml` | `server/services/index.ts`, `server/config.ts`, `helm_deploy/hmpps-manage-users/values.yaml` |
| datastore | `hmpps-redis` (k8s secret) | `connect-redis` session store (cookie `hmpps-manage-users.session`) and `RedisTokenStore`. Enabled by `REDIS_ENABLED`, TLS by `REDIS_TLS_ENABLED` | `server/middleware/setUpWebSession.ts`, `server/data/index.ts` |
| service | DPS Core UI | Only linked to, via the `dpsUrl` template global from `DPS_ENDPOINT_URL` (prod `https://digital.prison.service.justice.gov.uk`) | `server/utils/nunjucksSetup.ts` |
| other | ServiceNow | `ROLE_REMOVAL_SERVICE_NOW_LINK`, a link shown for centrally managed roles | `server/middleware/route/restrictedRolesMiddleware.ts`, `helm_deploy/values-prod.yaml` |
| other | Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING`, via `@ministryofjustice/hmpps-azure-telemetry` | `server/utils/azureAppInsights.ts`, `helm_deploy/hmpps-manage-users/values.yaml` |

### HMPPS Auth and token verification endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /oauth/authorize` | Browser redirect to `HMPPS_AUTH_EXTERNAL_URL` | `server/middleware/setUpAuthentication.ts:25` |
| http-endpoint | `POST /oauth/token` | Code exchange with Basic auth built from `AUTH_CODE_CLIENT_ID:AUTH_CODE_CLIENT_SECRET` | `server/middleware/setUpAuthentication.ts:26`, `server/utils/clientCredentials.ts` |
| http-endpoint | `/sign-out`, `/account-details`, `/terms` | Browser redirects to HMPPS Auth | `server/middleware/setUpAuthentication.ts` |
| http-endpoint | `DELETE /token/self` | token-verification-api. Best-effort revocation on switch-account | `server/middleware/setUpAuthentication.ts:82` |
| http-endpoint | `GET /health/ping` | Health pings to all three APIs | `server/config.ts` |

### hmpps-manage-users-api endpoints

All of these are defined in `server/data/manageUsersApiClient.ts`. The client also defines `GET /users/me` and `GET /users/me/roles`, but nothing outside the tests calls them.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /bulk-jobs/user-role-additions` | Multipart upload: `bulkJobDetails` (JSON) and `userCsv` | `manageUsersApiClient.ts:66` |
| http-endpoint | `GET /bulk-jobs/user-role-additions`, `GET …/{id}`, `GET …/{id}/download` | Job list (pageNumber, pageSize, search), details, raw CSV | `manageUsersApiClient.ts:89-102` |
| http-endpoint | `GET/POST /email-domains`, `GET/DELETE /email-domains/{id}` | Email domains | `manageUsersApiClient.ts:104-118` |
| http-endpoint | `POST /externalusers/create` | Returns the new user id as text | `manageUsersApiClient.ts:120` |
| http-endpoint | `GET /externalusers/crsgroup/{groupCode}`, `GET /externalusers/id/{userId}`, `GET /externalusers/search` | External user lookup and search (name, groups, roles, status, page, size) | `manageUsersApiClient.ts:126-159` |
| http-endpoint | `GET /externalusers/me/assignable-groups`, `GET /externalusers/me/searchable-roles`, `GET /externalusers/{userId}/assignable-roles` | What the current admin may assign or search on | `manageUsersApiClient.ts:134-163` |
| http-endpoint | `PUT /externalusers/{userId}/enable`, `PUT /externalusers/{userId}/disable` | Disable with an optional `{ reason }` body | `manageUsersApiClient.ts:165-179` |
| http-endpoint | `POST /externalusers/{userId}/email` | Change email | `manageUsersApiClient.ts:173` |
| http-endpoint | `GET /externalusers/{userId}/groups`, `PUT/DELETE /externalusers/{userId}/groups/{group}` | Group membership (`children=false`) | `manageUsersApiClient.ts:181-191` |
| http-endpoint | `GET/POST /externalusers/{userId}/roles`, `DELETE /externalusers/{userId}/roles/{role}` | External user roles | `manageUsersApiClient.ts:193-203` |
| http-endpoint | `POST /groups`, `GET/PUT/DELETE /groups/{group}`, `POST /groups/child`, `GET/PUT/DELETE /groups/child/{group}`, `GET /groups/subset/crs` | Groups, child groups, CRS subset | `manageUsersApiClient.ts:205-239` |
| http-endpoint | `POST /linkedprisonusers/admin`, `/general`, `/lsa` | Create a linked DPS account | `manageUsersApiClient.ts:241-251` |
| http-endpoint | `GET /notification/banner/{notificationType}` | Banner messages (`DPSMENU`, `ROLES`) | `manageUsersApiClient.ts:253` |
| http-endpoint | `POST /prisonusers`, `GET /prisonusers/search`, `GET /prisonusers/download`, `GET /prisonusers/download/admins`, `GET /prisonusers/reference-data/caseloads` | DPS user create, search, downloads, caseload reference data | `manageUsersApiClient.ts:257-317` |
| http-endpoint | `GET /prisonusers/{username}/details`, `GET …/administered-by`, `GET/POST …/caseloads`, `DELETE …/caseloads/{caseloadId}`, `GET/POST …/roles`, `DELETE …/roles/{roleCode}`, `POST …/email`, `POST …/email/sync`, `PUT …/enable-user`, `PUT …/disable-user` | Manage a DPS user | `manageUsersApiClient.ts:319-374` |
| http-endpoint | `GET /users/me/caseloads` | The signed-in user's caseloads (needs no special role) | `manageUsersApiClient.ts:328` |
| http-endpoint | `GET /roles` (`adminTypes`), `GET /roles/paged`, `POST /roles`, `GET/PUT /roles/{roleCode}`, `PUT …/admintype`, `PUT …/description` | Roles | `manageUsersApiClient.ts:376-416` |
| http-endpoint | `GET/POST /users/allowlist`, `GET /users/allowlist/{username}`, `PATCH /users/allowlist/{id}` | Allow list | `manageUsersApiClient.ts:418-439` |
| http-endpoint | `GET /users/{username}/email` | `unverified=true`. A 404 is mapped to an empty email | `manageUsersApiClient.ts:449` |

### Runtime packages and configuration

| Kind | Name | Details | Evidence |
|---|---|---|---|
| package | `@ministryofjustice/hmpps-rest-client` | Base `RestClient`, `asUser`, `AgentConfig` | `package.json`, `server/data/manageUsersApiClient.ts` |
| package | `@ministryofjustice/hmpps-auth-clients` | `AuthenticationClient`, `VerificationClient`, token stores | `server/data/index.ts`, `server/middleware/setUpAuthentication.ts` |
| package | `@ministryofjustice/hmpps-audit-client` | `AuditServiceFactory`, `AuditService` | `server/services/index.ts` |
| package | `@ministryofjustice/hmpps-monitoring` | `/health`, `/info`, `/ping` | `server/middleware/setUpHealthChecks.ts` |
| package | `@ministryofjustice/hmpps-azure-telemetry` | Telemetry and user metadata middleware | `server/app.ts` |
| package | `govuk-frontend`, `@ministryofjustice/frontend` | Nunjucks macros and styles | `server/utils/nunjucksSetup.ts` |
| package | `express`, `express-session`, `connect-redis`, `redis`, `passport`, `passport-oauth2`, `csrf-sync`, `helmet`, `multer`, `csv-parser`, `@json2csv/plainjs`, `jwt-decode`, `nunjucks` | Web framework and helpers | `package.json` |
| other | Secrets (names only) | `AUTH_CODE_CLIENT_ID`, `AUTH_CODE_CLIENT_SECRET`, `CLIENT_CREDS_CLIENT_ID`, `CLIENT_CREDS_CLIENT_SECRET`, `SESSION_SECRET`, `REDIS_HOST`, `REDIS_AUTH_TOKEN`, `AUDIT_SQS_QUEUE_URL`, `APPINSIGHTS_INSTRUMENTATIONKEY`, `APPLICATIONINSIGHTS_CONNECTION_STRING`. They come from the k8s secrets `hmpps-manage-users`, `hmpps-manage-users-client-creds`, `sqs-hmpps-audit-secret`, `hmpps-redis` and `hmpps-manage-users-application-insights` | `helm_deploy/hmpps-manage-users/values.yaml` |

For the full list of environment variables, see [Development](development.md#configuration).
