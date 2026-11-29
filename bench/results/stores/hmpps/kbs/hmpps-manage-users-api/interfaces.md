---
title: Interfaces
summary: Every REST endpoint hmpps-manage-users-api exposes (with required roles), plus the upstream APIs, queues, database, packages and secrets it depends on.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/UserController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/UserSearchController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/RolesController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/UserAllowlistController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/NotificationBannerController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/bulkjob/BulkJobsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/external/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/prison/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/adapter/
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/event/
  - src/main/resources/application.yml
  - helm_deploy/hmpps-manage-users-api/values.yaml
  - build.gradle.kts
provides:
  - kind: service
    name: "hmpps-manage-users-api"
    note: Container image ghcr.io/ministryofjustice/hmpps-manage-users-api, host manage-users-api.hmpps.service.justice.gov.uk
  - kind: http-endpoint
    name: "GET /users/{username}"
    note: User details found across external, NOMIS, Azure and Delius sources
  - kind: http-endpoint
    name: "GET /users/me"
  - kind: http-endpoint
    name: "GET /users/me/groups"
  - kind: http-endpoint
    name: "GET /users/{username}/email"
  - kind: http-endpoint
    name: "GET /users/me/email"
  - kind: http-endpoint
    name: "GET /users/me/roles"
  - kind: http-endpoint
    name: "GET /users/{username}/roles"
  - kind: http-endpoint
    name: "POST /users/has-role"
    note: Paged IMS_USER role check for up to 50 usernames; ROLE_INTEL_ADMIN
  - kind: http-endpoint
    name: "GET /users/search"
    note: Searches HMPPS Auth's user records across auth sources
  - kind: http-endpoint
    name: "GET /users/me/caseloads"
  - kind: http-endpoint
    name: "PUT /users/me/activeCaseLoad"
  - kind: http-endpoint
    name: "GET /roles/delius"
  - kind: http-endpoint
    name: "GET /roles"
  - kind: http-endpoint
    name: "GET /roles/paged"
  - kind: http-endpoint
    name: "GET /roles/{role}"
  - kind: http-endpoint
    name: "POST /roles"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/description"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/admintype"
  - kind: http-endpoint
    name: "POST /users/allowlist"
  - kind: http-endpoint
    name: "GET /users/allowlist"
  - kind: http-endpoint
    name: "GET /users/allowlist/{username}"
  - kind: http-endpoint
    name: "PATCH /users/allowlist/{id}"
  - kind: http-endpoint
    name: "GET /notification/banner/{page}"
  - kind: http-endpoint
    name: "POST /bulk-jobs/user-role-additions"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions/{id}"
  - kind: http-endpoint
    name: "GET /bulk-jobs/user-role-additions/{id}/download"
  - kind: http-endpoint
    name: "GET /externalusers/{username}"
  - kind: http-endpoint
    name: "GET /externalusers/id/{userId}"
  - kind: http-endpoint
    name: "GET /externalusers/search"
  - kind: http-endpoint
    name: "GET /externalusers"
    note: Find external users by email query parameter
  - kind: http-endpoint
    name: "GET /externalusers/crsgroup/{crsgroupcode}"
  - kind: http-endpoint
    name: "POST /externalusers/create"
  - kind: http-endpoint
    name: "PUT /externalusers/{userId}/enable"
  - kind: http-endpoint
    name: "PUT /externalusers/{userId}/disable"
  - kind: http-endpoint
    name: "POST /externalusers/{userId}/email"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/roles"
  - kind: http-endpoint
    name: "POST /externalusers/{userId}/roles"
  - kind: http-endpoint
    name: "GET /externalusers/{userId}/groups"
  - kind: http-endpoint
    name: "GET /groups"
  - kind: http-endpoint
    name: "GET /groups/subset/crs"
  - kind: http-endpoint
    name: "GET /email-domains"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/details"
  - kind: http-endpoint
    name: "GET /prisonusers/by-email/{email}/details"
  - kind: http-endpoint
    name: "POST /prisonusers/find-by-usernames"
  - kind: http-endpoint
    name: "GET /prisonusers"
    note: Find prison users by firstName and lastName; ROLE_USE_OF_FORCE or ROLE_STAFF_SEARCH
  - kind: http-endpoint
    name: "GET /prisonusers/search"
  - kind: http-endpoint
    name: "GET /prisonusers/find-by-caseload-and-role"
  - kind: http-endpoint
    name: "POST /prisonusers"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/roles"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/roles"
  - kind: http-endpoint
    name: "GET /prisonusers/{username}/caseloads"
  - kind: http-endpoint
    name: "POST /prisonusers/{username}/email/sync"
  - kind: http-endpoint
    name: "GET /health/ping"
  - kind: topic
    name: "audit"
    note: HMPPS audit events BULK_USER_ROLES_ASSIGN_ROLE_* published via HmppsAuditService
  - kind: topic
    name: "bulkuserjobqueue"
    note: Internal SQS queue id; published and consumed only by this service
  - kind: topic
    name: "bulkuserjobitemqueue"
    note: Internal SQS queue id; published and consumed only by this service
  - kind: datastore
    name: "bulk_user_job"
  - kind: datastore
    name: "bulk_user_job_item"
consumes:
  - kind: service
    name: "hmpps-auth"
    note: Token issuer and JWKS; REST under /api/*
  - kind: service
    name: "hmpps-external-users-api"
  - kind: service
    name: "nomis-user-roles-api"
  - kind: service
    name: "hmpps-auth-and-delius"
    note: Delius user lookups (DELIUS_ENDPOINT_URL)
  - kind: service
    name: "GOV.UK Notify"
  - kind: http-endpoint
    name: "POST /oauth/token"
    note: HMPPS Auth client-credentials token
  - kind: http-endpoint
    name: "GET /.well-known/jwks.json"
    note: HMPPS Auth JWKS for validating inbound JWTs
  - kind: http-endpoint
    name: "POST /api/new-token"
  - kind: http-endpoint
    name: "POST /api/token/email-type"
  - kind: http-endpoint
    name: "POST /api/token/reset/{userId}"
  - kind: http-endpoint
    name: "GET /api/user/{username}/authEmail"
  - kind: http-endpoint
    name: "GET /api/azureuser/{username}"
  - kind: http-endpoint
    name: "GET /api/services/{serviceCode}"
  - kind: http-endpoint
    name: "GET /api/user/{username}/{source}"
  - kind: http-endpoint
    name: "GET /api/user/search"
  - kind: http-endpoint
    name: "GET /api/user/allowlist"
  - kind: http-endpoint
    name: "POST /api/user/allowlist"
  - kind: http-endpoint
    name: "PATCH /api/user/allowlist/{id}"
  - kind: http-endpoint
    name: "PUT /api/prisonuser/{username}/email"
  - kind: http-endpoint
    name: "POST /api/prisonuser/{username}/email/sync"
  - kind: http-endpoint
    name: "POST /api/prisonuser/email"
  - kind: http-endpoint
    name: "GET /api/user/{username}/recognised"
  - kind: http-endpoint
    name: "GET /users/{username}/roles"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "POST /users/{username}/roles"
    note: nomis-user-roles-api; also used by bulk jobs with a system token
  - kind: http-endpoint
    name: "GET /users/basic/{username}"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "POST /users/basic/find-by-usernames"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "GET /users/download"
    note: nomis-user-roles-api, 3 minute timeout
  - kind: http-endpoint
    name: "GET /me/caseloads"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "PUT /users/{username}/default-caseload/{defaultCaseloadId}"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "POST /users/general-account"
    note: nomis-user-roles-api
  - kind: http-endpoint
    name: "GET /users/search"
    note: hmpps-external-users-api
  - kind: http-endpoint
    name: "GET /users/username/{userName}/roles"
    note: hmpps-external-users-api
  - kind: http-endpoint
    name: "POST /users/user/create"
    note: hmpps-external-users-api
  - kind: http-endpoint
    name: "GET /roles/paged"
    note: hmpps-external-users-api
  - kind: http-endpoint
    name: "GET /validate/email-domain"
    note: hmpps-external-users-api
  - kind: http-endpoint
    name: "GET /user/{username}"
    note: hmpps-auth-and-delius
  - kind: datastore
    name: "PostgreSQL (RDS)"
    note: Connection from the rds-instance-output secret
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "uk.gov.service.notify:notifications-java-client"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "com.google.guava:guava"
  - kind: package
    name: "org.apache.commons:commons-csv"
  - kind: package
    name: "org.apache.commons:commons-text"
  - kind: package
    name: "com.google.code.gson:gson"
  - kind: package
    name: "com.pauldijou:jwt-core_2.11"
  - kind: package
    name: "org.postgresql:postgresql"
  - kind: package
    name: "org.flywaydb:flyway-core"
---

# Interfaces

Everything that crosses the boundary of `hmpps-manage-users-api`. Controllers live under `src/main/kotlin/uk/gov/justice/digital/hmpps/manageusersapi/resource/`. Paths below are relative to that directory unless stated otherwise. All endpoints except health/info need a bearer JWT issued by HMPPS Auth (`spring.security.oauth2.resourceserver.jwt.jwk-set-uri` in `src/main/resources/application.yml`). Role checks use `@PreAuthorize`. An endpoint listed without a role still needs authentication.

## Provides

### Generic (cross-source) user endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{username}` | `UserDetailsDto`, looked up in external users → NOMIS → Azure → Delius; adds the Auth UUID | `UserController.kt:51` |
| http-endpoint | `GET /users/me` | Current user, looked up in the source from the token's `authSource` | `UserController.kt:84` |
| http-endpoint | `GET /users/me/groups` | External-user groups (with children) for the current user | `UserController.kt:97` |
| http-endpoint | `GET /users/{username}/email` | Email from HMPPS Auth, falling back to the source system; `?unverified=` ; 204 if unverified | `UserController.kt:105` |
| http-endpoint | `GET /users/me/email` | As above for the current user | `UserController.kt:150` |
| http-endpoint | `GET /users/me/roles` | `ROLE_*` authorities from the token, with the prefix stripped | `UserController.kt:170` |
| http-endpoint | `GET /users/{username}/roles` | Roles from the first source that has the user; `ROLE_INTEL_ADMIN`, `ROLE_PCMS_USER_ADMIN`, `ROLE_PF_USER_ADMIN`, `ROLE_USER_PERMISSIONS__RO` | `UserController.kt:178` |
| http-endpoint | `POST /users/has-role` | Body `{usernames: [...]}` (≤50), `page`, `size` 1-50; returns whether each user has `IMS_USER`; `ROLE_INTEL_ADMIN` | `UserController.kt:209` |
| http-endpoint | `GET /roles/delius` | The configured Delius role → HMPPS role mapping | `UserController.kt:236` |
| http-endpoint | `GET /users/me/caseloads` | Current user's NOMIS caseloads | `UserController.kt:245` |
| http-endpoint | `PUT /users/me/activeCaseLoad` | Body `{caseLoadId}`; sets the NOMIS default caseload if the user has it, otherwise 403 | `UserController.kt:255` |
| http-endpoint | `GET /users/search` | Proxies HMPPS Auth `/api/user/search` (`name`, `status`, `authSources`, `page`, `size`, `sort`); `ROLE_INTEL_ADMIN`, `ROLE_PCMS_USER_ADMIN`, `ROLE_PF_USER_ADMIN`, `ROLE_MANAGE_USERS__USERS_SEARCH_RO`. Ingress limits it to 2 rps | `UserSearchController.kt:20` |

### Roles, allowlist, banner

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /roles` | Creates the role in external-users, and in NOMIS when the admin type includes `DPS_ADM`/`DPS_LSA`; `ROLE_ROLES_ADMIN` | `RolesController.kt:39` |
| http-endpoint | `GET /roles/{role}` | `ROLE_ROLES_ADMIN` or `ROLE_VIEW_ADMINISTRABLE_USER_ROLES` | `RolesController.kt:76` |
| http-endpoint | `GET /roles` | `?adminTypes=`; also allowed for `ROLE_MAINTAIN_ACCESS_ROLES[_ADMIN]` | `RolesController.kt:90` |
| http-endpoint | `GET /roles/paged` | Paged roles | `RolesController.kt:102` |
| http-endpoint | `PUT /roles/{roleCode}`, `PUT /roles/{roleCode}/description`, `PUT /roles/{roleCode}/admintype` | Change name / description / admin type; `ROLE_ROLES_ADMIN` | `RolesController.kt:140`, `:179`, `:218` |
| http-endpoint | `POST /users/allowlist`, `GET /users/allowlist`, `GET /users/allowlist/{username}`, `PATCH /users/allowlist/{id}` | Proxies HMPPS Auth `/api/user/allowlist`; `ROLE_MANAGE_USER_ALLOW_LIST` | `UserAllowlistController.kt:37` |
| http-endpoint | `GET /notification/banner/{page}` | `page` = `ROLES`, `EMPTY`, `DPSMENU`; returns text from `notification.banner.*` config | `NotificationBannerController.kt:17` |

### Bulk jobs (`ROLE_MANAGE_USER_BULK_JOBS`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /bulk-jobs/user-role-additions` | Multipart: `userCsv` (.csv, one column, optional `userId` header) + `bulkJobDetails` (`jiraReference`, `roles`); returns 202 `{id}` | `bulkjob/BulkJobsController.kt:42` |
| http-endpoint | `GET /bulk-jobs/user-role-additions` | `search`, `pageNumber`, `pageSize` | `bulkjob/BulkJobsController.kt:60` |
| http-endpoint | `GET /bulk-jobs/user-role-additions/{id}` | Totals and success/error counts | `bulkjob/BulkJobsController.kt:89` |
| http-endpoint | `GET /bulk-jobs/user-role-additions/{id}/download` | `text/csv` with `userId,roleCode,status,reason`; only works once the job is COMPLETE | `bulkjob/BulkJobsController.kt:102` |

### External users (`resource/external`)

Most need `ROLE_MAINTAIN_OAUTH_USERS` or `ROLE_AUTH_GROUP_MANAGER`. The role endpoints also accept `ROLE_MAINTAIN_IMS_USERS`.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /externalusers/{username}`, `GET /externalusers/id/{userId}`, `GET /externalusers?email=`, `GET /externalusers/search` | Look up / search external users | `external/UserSearchController.kt:120-187` |
| http-endpoint | `GET /externalusers/crsgroup/{crsgroupcode}` | `ROLE_CONTRACT_MANAGER_VIEW_GROUP` | `external/UserSearchController.kt:35` |
| http-endpoint | `POST /externalusers/create` | Creates the user, sends an initial-password email | `external/UserController.kt:171` |
| http-endpoint | `PUT /externalusers/{userId}/enable`, `PUT /externalusers/{userId}/disable` | Enable (sends email) / disable with reason | `external/UserController.kt:47`, `:81` |
| http-endpoint | `POST /externalusers/{userId}/email` | Change email (verification or initial-password email) | `external/UserController.kt:132` |
| http-endpoint | `GET /externalusers/me/assignable-groups` | | `external/UserController.kt:39` |
| http-endpoint | `GET/POST /externalusers/{userId}/roles`, `PUT/DELETE /externalusers/{userId}/roles/{role}`, `GET /externalusers/{userId}/assignable-roles`, `GET /externalusers/me/searchable-roles` | User roles | `external/UserRolesController.kt` |
| http-endpoint | `GET /externalusers/{userId}/groups`, `PUT/DELETE /externalusers/{userId}/groups/{group}` | User groups (GET also allows `ROLE_VIEW_USER_GROUPS`) | `external/UserGroupController.kt` |
| http-endpoint | `GET/POST /groups`, `GET /groups/subset/crs`, `GET/PUT/DELETE /groups/{group}`, `POST /groups/child`, `GET/PUT/DELETE /groups/child/{group}` | Group maintenance (writes need `ROLE_MAINTAIN_OAUTH_USERS`) | `external/GroupsController.kt` |
| http-endpoint | `GET/POST /email-domains`, `GET/DELETE /email-domains/{id}` | `ROLE_MAINTAIN_EMAIL_DOMAINS` | `external/EmailDomainController.kt` |

### Prison (NOMIS/DPS) users (`resource/prison`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /prisonusers` | Create a DPS user (`userType` `DPS_ADM`/`DPS_GEN`/`DPS_LSA`); checks the email domain; sends an initial-password email; `ROLE_CREATE_USER` | `prison/UserController.kt:405` |
| http-endpoint | `POST /linkedprisonusers/admin`, `/lsa`, `/general` | Link a new admin/LSA/general account to an existing one; `ROLE_CREATE_USER` | `prison/UserController.kt:529-588` |
| http-endpoint | `GET /prisonusers/{username}` | Also allowed for `ROLE_MANAGE_NOMIS_USER_ACCOUNT`, `ROLE_STAFF_SEARCH` | `prison/UserController.kt:434` |
| http-endpoint | `POST /prisonusers/find-by-usernames` | Basic details map | `prison/UserController.kt:454` |
| http-endpoint | `GET /prisonusers/{username}/details`, `GET /prisonusers/by-email/{email}/details` | Full details (by-email needs `ROLE_MANAGE_USERS__USER_ACCOUNT__RO`) | `prison/UserController.kt:474`, `:513` |
| http-endpoint | `GET /prisonusers?firstName&lastName` | Emails come from HMPPS Auth where Auth has them; `ROLE_USE_OF_FORCE`, `ROLE_STAFF_SEARCH` | `prison/UserController.kt:643` |
| http-endpoint | `GET /prisonusers/search`, `GET /prisonusers/download`, `GET /prisonusers/download/admins` | Filtered search / CSV-style downloads | `prison/UserController.kt:63`, `:212`, `:277` |
| http-endpoint | `GET /prisonusers/find-by-caseload-and-role` | `USERS__PRISON_USERS__FIND_BY_CASELOAD_AND_ROLE__RO` | `prison/UserController.kt:147` |
| http-endpoint | `GET /prisonusers/{username}/administered-by` | `ROLE_MAINTAIN_ACCESS_ROLES` | `prison/UserController.kt:352` |
| http-endpoint | `POST /prisonusers/{username}/email` | Change email and send a verification email | `prison/UserController.kt:367` |
| http-endpoint | `PUT /prisonusers/{username}/enable-user`, `PUT /prisonusers/{username}/disable-user` | Unlock / lock; `ROLE_MANAGE_NOMIS_USER_ACCOUNT` | `prison/UserController.kt:674`, `:713` |
| http-endpoint | `GET/POST /prisonusers/{username}/roles`, `DELETE /prisonusers/{username}/roles/{roleCode}` | DPS roles (names enriched from external-users) | `prison/UserRolesController.kt` |
| http-endpoint | `GET/POST /prisonusers/{username}/caseloads`, `DELETE /prisonusers/{username}/caseloads/{caseloadId}` | Caseloads (writes need `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN`) | `prison/UserCaseloadsController.kt` |
| http-endpoint | `GET /prisonusers/reference-data/caseloads` | Caseload reference data | `prison/ReferenceDataController.kt:21` |
| http-endpoint | `POST /prisonusers/{username}/email/sync` | Copy the NOMIS email into HMPPS Auth | `prison/SyncController.kt:24` |

### Operational, events and data

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health/ping`, `GET /health`, `GET /info` | Actuator at base path `/`; `/health` includes upstream ping checks | `application.yml` (`management`), `health/*.kt` |
| http-endpoint | `/swagger-ui/index.html`, `/v3/api-docs` | Enabled only where `SPRINGDOC_*_ENABLED` is true (dev) | `helm_deploy/values-dev.yaml` |
| topic | `audit` (HMPPS audit queue) | `BULK_USER_ROLES_ASSIGN_ROLE_ATTEMPT/SUCCESS/FAILURE/REDUNDANT`, `service = hmpps-manage-users-api`, `subjectType = USERNAME` | `service/bulkjob/BulkUserJobItemRoleAssignmentService.kt:91` |
| topic | `bulkuserjobqueue`, `bulkuserjobitemqueue` | Internal SQS queues (ids); real names come from Kubernetes secrets | `event/BulkJobPublisher.kt`, `event/BulkUserJobItemPublisher.kt` |
| datastore | `bulk_user_job`, `bulk_user_job_item` | Postgres tables owned by this service | `db/migration/V1_0__bulk_user_job.sql` |
| service | `hmpps-manage-users-api` | Image `ghcr.io/ministryofjustice/hmpps-manage-users-api` | `helm_deploy/hmpps-manage-users-api/values.yaml` |

## Consumes

### Upstream services

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | Base `hmpps-auth.endpoint.url` (`HMPPS_AUTH_ENDPOINT_URL`); JWKS, `/oauth/token`, REST `/api/*`; links in emails use `hmpps-auth.external.endpoint.url` (sign-in host) | `adapter/auth/AuthApiService.kt`, `helm_deploy/values-prod.yaml` |
| service | `hmpps-external-users-api` | Base `external-users.endpoint.url` (`EXTERNAL_USERS_ENDPOINT_URL`) | `adapter/external/*.kt` |
| service | `nomis-user-roles-api` | Base `nomis.endpoint.url` (`NOMIS_ENDPOINT_URL`) | `adapter/nomis/*.kt` |
| service | `hmpps-auth-and-delius` | Base `delius.endpoint.url` (`DELIUS_ENDPOINT_URL`); only `GET /user/{username}` | `adapter/delius/UserApiService.kt` |
| service | GOV.UK Notify | `NotificationClient` with templates `application.notify.*.template` | `config/NotificationConfig.kt`, `adapter/email/EmailAdapter.kt` |

### Upstream endpoints

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | HMPPS Auth `POST /api/new-token`, `POST /api/token/email-type`, `POST /api/token/reset/{userId}` | Tokens for initial-password / verify-email links | `adapter/auth/AuthApiService.kt:35-59` |
| http-endpoint | HMPPS Auth `GET /api/user/{username}/authEmail`, `GET /api/user/{username}/{source}`, `GET /api/user/{username}/recognised`, `GET /api/azureuser/{username}`, `GET /api/services/{serviceCode}` | Lookups (service token) | `adapter/auth/AuthApiService.kt:61-91` |
| http-endpoint | HMPPS Auth `PUT /api/prisonuser/{username}/email`, `POST /api/prisonuser/{username}/email/sync`, `POST /api/prisonuser/email` | Prison-user emails held in Auth | `adapter/auth/AuthApiService.kt:93-101` |
| http-endpoint | HMPPS Auth `PUT /api/externaluser/sync/{username}/email`, `PUT /api/externaluser/sync/{username}/enabled`, `POST /api/externaluser/sync/create` | Only when `hmpps-auth.sync-user=true` (default `false`) | `adapter/auth/AuthApiService.kt:83-89`, `service/external/UserService.kt:28` |
| http-endpoint | HMPPS Auth `GET /api/user/search`, `/api/user/allowlist` (GET, POST), `GET /api/user/allowlist/{username}`, `PATCH /api/user/allowlist/{id}` | Caller's token is forwarded | `adapter/auth/AuthApiService.kt:103-149` |
| http-endpoint | nomis-user-roles-api `/users/...` | `GET /users/{username}`, `GET /users/basic/{username}`, `POST /users/basic/find-by-usernames`, `GET /users/user?email=`, `GET /users/staff`, `GET /users`, `GET /users/download`, `GET /users/download/admins`, `POST /users/admin-account`, `/general-account`, `/local-admin-account`, `POST /users/link-*-account/{username}`, `PUT /users/{username}/lock-user`, `/unlock-user`, `GET /users/{username}/administered-by/{admin}` | `adapter/nomis/UserApiService.kt` |
| http-endpoint | nomis-user-roles-api roles and caseloads | `POST /roles`, `PUT /roles/{roleCode}`, `GET/POST /users/{username}/roles`, `DELETE /users/{username}/roles/{role}`, `GET /me/caseloads`, `PUT /users/{username}/default-caseload/{id}`, `GET/POST /users/{username}/caseloads`, `DELETE /users/{username}/caseloads/{caseloadId}`, `GET /reference-data/caseloads` | `adapter/nomis/RolesApiService.kt`, `CaseloadsApiService.kt`, `ReferenceDataApiService.kt` |
| http-endpoint | hmpps-external-users-api users | `GET /users/{username}`, `GET /users/id/{userId}`, `GET /users?email=`, `GET /users/search`, `GET /users/crsgroup/{code}`, `POST /users/user/create`, `PUT /users/id/{userId}/email`, `GET /users/id/{userId}/password/present`, `PUT /users/{userId}/enable`, `/disable` | `adapter/external/UserApiService.kt`, `UserSearchApiService.kt` |
| http-endpoint | hmpps-external-users-api roles, groups, domains | `/roles`, `/roles/paged`, `/roles/{roleCode}[/description|/admintype]`, `/users/{userId}/roles[/{role}]`, `/users/username/{userName}/roles`, `/users/{userId}/assignable-roles`, `/users/me/searchable-roles`, `/groups...`, `/users/{userId}/groups[/{group}]`, `/users/me/assignable-groups`, `/email-domains[/{id}]`, `GET /validate/email-domain` | `adapter/external/*.kt` |
| http-endpoint | Each upstream `GET /health/ping` | Health checks and connection warm-up | `health/*.kt`, `config/AbstractWebClientConfiguration.kt:170` |

### Infrastructure, packages, configuration

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | PostgreSQL (RDS) | `jdbc:postgresql://${DATABASE_ENDPOINT}/${DATABASE_NAME}?sslmode=verify-full` | `application.yml`, `values.yaml` (`rds-instance-output`) |
| topic | SQS via `hmpps-sqs-spring-boot-starter` | Queue ids `bulkuserjobqueue`, `bulkuserjobitemqueue`, `audit` | `application.yml` (`hmpps.sqs.queues`) |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | `HmppsAuthenticationHolder`, `HealthPingCheck`, `authorisedWebClient` | `build.gradle.kts` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | `HmppsQueueService`, `HmppsAuditService` | `build.gradle.kts` |
| package | `uk.gov.service.notify:notifications-java-client`, `com.google.guava:guava`, `org.apache.commons:commons-csv`, `org.apache.commons:commons-text`, `org.springdoc:springdoc-openapi-starter-webmvc-ui`, `com.google.code.gson:gson`, `com.pauldijou:jwt-core_2.11`, `org.postgresql:postgresql`, `org.flywaydb:flyway-core` | Runtime libraries | `build.gradle.kts` |
| other | Secrets (env names) | `HMPPS_AUTH_CLIENT_CLIENT_ID/SECRET`, `NOMIS_CLIENT_CLIENT_ID/SECRET`, `EXTERNAL_USERS_CLIENT_CLIENT_ID/SECRET`, `DELIUS_CLIENT_CLIENT_ID/SECRET`, `APPLICATION_NOTIFY_KEY`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `DATABASE_*`, `HMPPS_SQS_QUEUES_*_QUEUE_NAME` / `_DQL_NAME` | `helm_deploy/hmpps-manage-users-api/values.yaml` |
| other | Config | `DELIUS_ROLES_MAPPINGS_<code>` (Delius role → HMPPS roles), `BANNER_ROLES/EMPTY/DPSMENU`, `APPLICATION_BULK_JOBS_THROTTLING_API_PERMITS_PER_SECOND` | `values.yaml`, `values-prod.yaml` |
