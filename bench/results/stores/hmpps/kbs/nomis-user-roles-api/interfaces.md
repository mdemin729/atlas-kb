---
title: Interfaces
summary: Every REST endpoint (with required roles) that nomis-user-roles-api provides, and the NOMIS Oracle tables, procedures, HMPPS Auth and libraries it consumes.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/resource
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/jpa/repository/UserPersonDetailRepository.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi/config/WebClientConfiguration.kt
  - src/main/resources/application.yml
  - src/main/resources/application-oracle.yml
  - helm_deploy/nomis-user-roles-api/values.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /users/{username}"
    note: Full user detail; MAINTAIN_ACCESS_ROLES(_ADMIN), MANAGE_NOMIS_USER_ACCOUNT or VIEW_NOMIS_STAFF_DETAILS
  - kind: http-endpoint
    name: "DELETE /users/{username}"
    note: Deletes user and drops Oracle schema user; ROLE_CREATE_USER; hidden from OpenAPI
  - kind: http-endpoint
    name: "GET /users/{username}/administered-by/{localAdministratorUsername}"
    note: Whether an LSA administers the user; ROLE_MAINTAIN_ACCESS_ROLES
  - kind: http-endpoint
    name: "GET /users/basic/{username}"
  - kind: http-endpoint
    name: "POST /users/basic/find-by-usernames"
  - kind: http-endpoint
    name: "GET /users/staff/{staffId}"
  - kind: http-endpoint
    name: "GET /users/staff"
    note: Find by first and last name; ROLE_USE_OF_FORCE or ROLE_STAFF_SEARCH
  - kind: http-endpoint
    name: "GET /users/user"
    note: Find by email; ROLE_MANAGE_NOMIS_USER_ACCOUNT
  - kind: http-endpoint
    name: "POST /users/user"
  - kind: http-endpoint
    name: "GET /users/emails"
  - kind: http-endpoint
    name: "GET /users"
    note: Paged, filtered user search
  - kind: http-endpoint
    name: "GET /users/download"
  - kind: http-endpoint
    name: "GET /users/download/admins"
  - kind: http-endpoint
    name: "GET /users/lastnames"
  - kind: http-endpoint
    name: "GET /me"
  - kind: http-endpoint
    name: "GET /me/caseloads"
  - kind: http-endpoint
    name: "GET /me/roles"
  - kind: http-endpoint
    name: "GET /reference-data/caseloads"
  - kind: http-endpoint
    name: "GET /roles"
  - kind: http-endpoint
    name: "POST /roles"
  - kind: http-endpoint
    name: "GET /roles/{code}"
  - kind: http-endpoint
    name: "PUT /roles/{code}"
  - kind: http-endpoint
    name: "DELETE /roles/{roleCode}"
  - kind: http-endpoint
    name: "PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole}"
    note: Upsert staff job classification; ROLE_NOMIS_MANAGE_USERS__STAFF_MEMBERS__RW
  - kind: http-endpoint
    name: "POST /users/general-account"
  - kind: http-endpoint
    name: "POST /users/local-admin-account"
  - kind: http-endpoint
    name: "POST /users/admin-account"
  - kind: http-endpoint
    name: "POST /users/link-general-account/{linkedUsername}"
  - kind: http-endpoint
    name: "POST /users/link-local-admin-account/{linkedUsername}"
  - kind: http-endpoint
    name: "POST /users/link-admin-account/{linkedUsername}"
  - kind: http-endpoint
    name: "GET /users/{username}/caseloads"
  - kind: http-endpoint
    name: "POST /users/{username}/caseloads/{caseloadId}"
  - kind: http-endpoint
    name: "POST /users/{username}/caseloads"
  - kind: http-endpoint
    name: "PUT /users/{username}/default-caseload/{defaultCaseloadId}"
  - kind: http-endpoint
    name: "DELETE /users/{username}/caseloads/{caseloadId}"
  - kind: http-endpoint
    name: "POST /users/{username}/record-sign-in"
  - kind: http-endpoint
    name: "PUT /users/{username}/lock-user"
  - kind: http-endpoint
    name: "PUT /users/{username}/unlock-user"
  - kind: http-endpoint
    name: "PUT /users/{username}/change-password"
  - kind: http-endpoint
    name: "PUT /users/{username}/change-email"
  - kind: http-endpoint
    name: "PUT /users/{username}/change-name"
  - kind: http-endpoint
    name: "POST /users/{username}/authenticate"
    note: Checks a NOMIS username/password; ROLE_MANAGE_NOMIS_USER_ACCOUNT
  - kind: http-endpoint
    name: "GET /users/{username}/roles"
  - kind: http-endpoint
    name: "POST /users/{username}/roles/{roleCode}"
  - kind: http-endpoint
    name: "POST /users/{username}/roles"
  - kind: http-endpoint
    name: "DELETE /users/{username}/roles/{roleCode}"
  - kind: http-endpoint
    name: "POST /users/add-roles/{roleCode}"
  - kind: http-endpoint
    name: "POST /users/remove-roles/{roleCode}"
  - kind: http-endpoint
    name: "POST /users/reassign-roles"
  - kind: service
    name: "ghcr.io/ministryofjustice/nomis-user-roles-api"
    note: Container image
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWT issuer; JWKS at api.base.url.oauth/.well-known/jwks.json and health ping
  - kind: datastore
    name: "STAFF_USER_ACCOUNTS"
  - kind: datastore
    name: "STAFF_MEMBERS"
  - kind: datastore
    name: "INTERNET_ADDRESSES"
  - kind: datastore
    name: "CASELOADS"
  - kind: datastore
    name: "USER_ACCESSIBLE_CASELOADS"
  - kind: datastore
    name: "USER_CASELOAD_ROLES"
  - kind: datastore
    name: "OMS_ROLES"
  - kind: datastore
    name: "LOCAL_ADMIN_AUTHORITIES"
  - kind: datastore
    name: "LAA_GENERAL_USERS"
  - kind: datastore
    name: "LAA_ADMINISTRATORS"
  - kind: datastore
    name: "LAA_CASELOADS"
  - kind: datastore
    name: "LAA_GRANTED_ROLES"
  - kind: datastore
    name: "STAFF_LOCATION_ROLES"
  - kind: datastore
    name: "REFERENCE_CODES"
  - kind: datastore
    name: "DBA_USERS"
  - kind: datastore
    name: "SYS.USER$"
  - kind: other
    name: "oms_utils"
    note: NOMIS PL/SQL package called for create/drop/lock/unlock/password/logon operations
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "com.oracle.database.jdbc:ojdbc11"
  - kind: package
    name: "io.hypersistence:hypersistence-utils-hibernate-71"
  - kind: package
    name: "org.hibernate.orm:hibernate-community-dialects"
  - kind: package
    name: "org.apache.commons:commons-lang3"
  - kind: package
    name: "org.apache.commons:commons-text"
  - kind: package
    name: "commons-codec:commons-codec"
  - kind: package
    name: "com.google.guava:guava"
  - kind: package
    name: "org.flywaydb:flyway-core"
  - kind: package
    name: "com.h2database:h2"
---

# Interfaces

Everything that crosses the boundary of `nomis-user-roles-api`. The service has only one inbound interface, the REST API. It has three outbound dependencies: the NOMIS Oracle database, HMPPS Auth (token verification and a health ping), and Application Insights telemetry. It does not publish or consume any message queues or topics.

All endpoints except `/health*` and `/info` need a bearer JWT that HMPPS Auth issued. The `ROLE_…` names below come from the `@PreAuthorize` expressions on each controller method. Spring Security's default resource-server setup comes from `hmpps-kotlin-spring-boot-starter`, and the repository has no security configuration of its own. That means endpoints without `@PreAuthorize` still need a valid token but no particular role.

## Provides

### User lookup and search (`resource/UserResource.kt`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{username}` | Full `UserDetail`. Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, MANAGE_NOMIS_USER_ACCOUNT, VIEW_NOMIS_STAFF_DETAILS | `resource/UserResource.kt:82` |
| http-endpoint | `DELETE /users/{username}` | Deletes the account rows and calls `oms_utils.drop_user`. `@Hidden` from OpenAPI. Role: CREATE_USER | `resource/UserResource.kt:50` |
| http-endpoint | `GET /users/{username}/administered-by/{localAdministratorUsername}` | Returns `UserAdministeredBy`: true if both are active in the same local admin authority. Role: MAINTAIN_ACCESS_ROLES | `resource/UserResource.kt:126` |
| http-endpoint | `GET /users/basic/{username}` | `UserBasicDetails` from a native query; 404 if missing. Same four roles as `GET /users/{username}` | `resource/UserResource.kt:159` |
| http-endpoint | `POST /users/basic/find-by-usernames` | Body: JSON list of usernames. Returns a map from username to `UserBasicDetails` | `resource/UserResource.kt:203` |
| http-endpoint | `GET /users/staff/{staffId}` | `StaffDetail` (general and admin accounts of a staff member). Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, VIEW_NOMIS_STAFF_DETAILS | `resource/UserResource.kt:242` |
| http-endpoint | `GET /users/staff?firstName=&lastName=` | Exact, case-insensitive name match. Roles: USE_OF_FORCE, STAFF_SEARCH | `resource/UserResource.kt:275` |
| http-endpoint | `GET /users/user?email=` | Users whose staff email matches (case-insensitive). Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserResource.kt:300` |
| http-endpoint | `POST /users/user?email=` | Email match combined with an optional list of usernames in the body. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserResource.kt:321` |
| http-endpoint | `GET /users/emails` | Every username with comma-joined emails (Oracle `LISTAGG`). Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserResource.kt:344`, `jpa/repository/UserAndEmailRepository.kt` |
| http-endpoint | `GET /users` | Paged search. Filters: `nameFilter`, `accessRoles`, `nomisRole`, `status`, `activeCaseload`, `caseload`, `inclusiveRoles`, `showOnlyLSAs`, `userType`. Non-central admins are restricted to the users they administer. Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, VIEW_NOMIS_STAFF_DETAILS, NOMIS_MANAGE_USERS__USER_ACCOUNTS__RO | `resource/UserResource.kt:358` |
| http-endpoint | `GET /users/download` | Unpaged version of the search, returning `UserSummaryWithEmail`. **No `@PreAuthorize`** (needs any valid token) | `resource/UserResource.kt:447` |
| http-endpoint | `GET /users/download/admins` | Unpaged search returning `GroupAdminSummaryWithEmail` with the groups each LSA administers. **No `@PreAuthorize`** | `resource/UserResource.kt:511` |
| http-endpoint | `GET /users/lastnames` | Username and last name for every user. Role: VIEW_NOMIS_STAFF_DETAILS | `resource/UserResource.kt:576` |

### Current user (`resource/MeResource.kt`)

These need a token with a `user_name`/subject. No role is required.

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /me` | `UserDetail` for the token's username | `resource/MeResource.kt:31` |
| http-endpoint | `GET /me/caseloads` | The caller's caseloads, without the DPS caseload `NWEB` | `resource/MeResource.kt:61` |
| http-endpoint | `GET /me/roles?include-nomis-roles=` | DPS roles, plus NOMIS roles per caseload if requested | `resource/MeResource.kt:107` |

### Account creation (`resource/UserAccountResource.kt`), all ROLE_CREATE_USER, 201 Created

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /users/general-account` | Body `CreateGeneralUserRequest`: new staff member, GENERAL account, default caseload | `resource/UserAccountResource.kt:38` |
| http-endpoint | `POST /users/local-admin-account` | Body `CreateLocalAdminUserRequest`: new staff member, ADMIN account, made administrator of `localAdminGroup` | `resource/UserAccountResource.kt:83` |
| http-endpoint | `POST /users/admin-account` | Body `CreateAdminUserRequest`: new staff member, ADMIN account (central admin caseload `CADM_I`) | `resource/UserAccountResource.kt:128` |
| http-endpoint | `POST /users/link-general-account/{linkedUsername}` | Adds a GENERAL account to the staff member that owns `linkedUsername` | `resource/UserAccountResource.kt:173` |
| http-endpoint | `POST /users/link-local-admin-account/{linkedUsername}` | Adds a local-admin account to an existing staff member | `resource/UserAccountResource.kt:222` |
| http-endpoint | `POST /users/link-admin-account/{linkedUsername}` | Adds an ADMIN account to an existing staff member | `resource/UserAccountResource.kt:271` |

### Account maintenance (`resource/UserManagementResource.kt`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /users/{username}/record-sign-in` | Calls `oms_utils.record_logon_date`, but only when `feature.record-logon-date` is true. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:39` |
| http-endpoint | `PUT /users/{username}/lock-user` | `oms_utils.lock_user`. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:82` |
| http-endpoint | `PUT /users/{username}/unlock-user` | `oms_utils.unlock_user`; also sets the staff status to ACTIVE. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:120` |
| http-endpoint | `PUT /users/{username}/change-password` | Raw password in the body. `oms_utils.change_user_password`; NOMIS rejections map to errorCode 1001/1002. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:158` |
| http-endpoint | `PUT /users/{username}/change-email` | Replaces the staff email. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserManagementResource.kt:241` |
| http-endpoint | `PUT /users/{username}/change-name` | Body `NameDetail`; names are stored upper-case. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserManagementResource.kt:282` |
| http-endpoint | `POST /users/{username}/authenticate` | Body `{password}`. Checks it against the Oracle `SYS.USER$` SHA-1 hash; 401 on mismatch. Role: MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:354` |

### Caseloads (`resource/UserCaseloadManagementResource.kt`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{username}/caseloads` | Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, VIEW_NOMIS_STAFF_DETAILS | `resource/UserCaseloadManagementResource.kt:35` |
| http-endpoint | `POST /users/{username}/caseloads/{caseloadId}` | Adds one caseload. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserCaseloadManagementResource.kt:85` |
| http-endpoint | `POST /users/{username}/caseloads` | Body: list of caseload IDs. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserCaseloadManagementResource.kt:144` |
| http-endpoint | `PUT /users/{username}/default-caseload/{defaultCaseloadId}` | Sets the working caseload. Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES | `resource/UserCaseloadManagementResource.kt:201` |
| http-endpoint | `DELETE /users/{username}/caseloads/{caseloadId}` | Also deactivates the matching LSA group membership. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserCaseloadManagementResource.kt:259` |

### User roles (`resource/UserRoleManagementResource.kt`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{username}/roles?include-nomis-roles=` | Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, VIEW_NOMIS_STAFF_DETAILS | `resource/UserRoleManagementResource.kt:40` |
| http-endpoint | `POST /users/{username}/roles/{roleCode}?caseloadId=NWEB` | Adds one role (201). Roles: MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES | `resource/UserRoleManagementResource.kt:103` |
| http-endpoint | `POST /users/{username}/roles?caseloadId=NWEB` | Body: list of role codes (201) | `resource/UserRoleManagementResource.kt:170` |
| http-endpoint | `DELETE /users/{username}/roles/{roleCode}?caseloadId=NWEB` | Removes a role | `resource/UserRoleManagementResource.kt:237` |
| http-endpoint | `POST /users/add-roles/{roleCode}` | Bulk. Body: comma-separated usernames (quotes stripped). Errors per user are logged and skipped | `resource/UserRoleManagementResource.kt:356` |
| http-endpoint | `POST /users/remove-roles/{roleCode}` | Bulk removal, same body format | `resource/UserRoleManagementResource.kt:303` |
| http-endpoint | `POST /users/reassign-roles` | Body `RoleAssignmentsSpecification`; returns `RoleAssignmentStats` per caseload. Role: MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserRoleManagementResource.kt:408` |

### Roles catalogue, reference data, staff members

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /roles?all-roles=&admin-roles=` | DPS (APP-type) roles by default; `all-roles=true` includes NOMIS roles. Roles: ROLES_ADMIN, MAINTAIN_ACCESS_ROLES_ADMIN, MAINTAIN_ACCESS_ROLES, VIEW_NOMIS_STAFF_DETAILS | `resource/RoleResource.kt:127` |
| http-endpoint | `POST /roles` | Body `CreateRoleRequest`. Roles: ROLES_ADMIN, MAINTAIN_ACCESS_ROLES_ADMIN | `resource/RoleResource.kt:40` |
| http-endpoint | `GET /roles/{code}` | Roles: ROLES_ADMIN, MAINTAIN_ACCESS_ROLES_ADMIN | `resource/RoleResource.kt:174` |
| http-endpoint | `PUT /roles/{code}` | Body `UpdateRoleRequest` | `resource/RoleResource.kt:82` |
| http-endpoint | `DELETE /roles/{roleCode}` | Role: DELETE_ROLES_ADMIN | `resource/RoleResource.kt:209` |
| http-endpoint | `GET /reference-data/caseloads` | Active GENERAL/INST caseloads (prisons). No `@PreAuthorize` | `resource/ReferenceDataResource.kt:18` |
| http-endpoint | `PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole}` | Body `JobClassificationRequest`. Creates or updates a `STAFF_LOCATION_ROLES` row. Role: NOMIS_MANAGE_USERS__STAFF_MEMBERS__RW | `resource/StaffMemberResource.kt:57` |

### Operational and other

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health`, `/health/ping`, `/info` | Spring Actuator at base path `/`; health includes the `hmppsAuth` ping | `src/main/resources/application.yml`, `health/HmppsAuthHealthPing.kt` |
| http-endpoint | `/v3/api-docs`, `/swagger-ui.html` | Turned off by default and on only in dev through `SPRINGDOC_*` env vars | `helm_deploy/values-dev.yaml` |
| service | `ghcr.io/ministryofjustice/nomis-user-roles-api` | Container image; ingress hosts `nomis-user-roles-api{-dev,-stage,-preprod}.prison.service.justice.gov.uk` | `helm_deploy/nomis-user-roles-api/values.yaml` |
| other | Application Insights custom events `NURA-*`, `UpdateRoleAssignment` | Audit trail for every mutation (for example `NURA-general-user-created`, `NURA-add-role-to-user`, `NURA-change-password`) | `service/UserService.kt`, `service/RoleService.kt`, `service/StaffMemberService.kt` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` (`api.base.url.oauth`, env `API_BASE_URL_OAUTH`) | Verifies JWTs with `${api.base.url.oauth}/.well-known/jwks.json`; health ping via `hmppsAuthHealthWebClient`. Hosts: `sign-in{-dev,-stage,-preprod}.hmpps.service.justice.gov.uk/auth` | `application.yml`, `config/WebClientConfiguration.kt`, `helm_deploy/values-*.yaml` |
| datastore | NOMIS Oracle DB, tables `STAFF_USER_ACCOUNTS`, `STAFF_MEMBERS`, `INTERNET_ADDRESSES`, `CASELOADS`, `USER_ACCESSIBLE_CASELOADS`, `USER_CASELOAD_ROLES`, `OMS_ROLES`, `LOCAL_ADMIN_AUTHORITIES`, `LAA_GENERAL_USERS`, `LAA_ADMINISTRATORS`, `LAA_CASELOADS`, `LAA_GRANTED_ROLES`, `STAFF_LOCATION_ROLES`, `REFERENCE_CODES` | Read/write through JPA | `jpa/*.kt` |
| datastore | `DBA_USERS`, `SYS.USER$` | Oracle dictionary: account status/profile/expiry (secondary table of `UserPersonDetail`) and the password hash (`SPARE4`) | `jpa/UserPersonDetail.kt:37`, `jpa/UserPassword.kt` |
| other | `oms_utils` PL/SQL package | `create_user`, `drop_user`, `expire_password`, `lock_user`, `unlock_user`, `change_user_password`, `record_logon_date` | `jpa/repository/UserPersonDetailRepository.kt` |
| other | Sequences `STAFF_ID`, `ROLE_ID`, `INTERNET_ADDRESS_ID` | ID generation for new staff, roles and emails | `jpa/Staff.kt`, `jpa/Role.kt`, `jpa/EmailAddress.kt` |
| other | Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` secret; Java agent in the image | `Dockerfile`, `helm_deploy/nomis-user-roles-api/values.yaml` |
| other | Config / secrets (names only) | `JDBC_URL`, `DB_USERNAME`, `DB_PASSWORD` (k8s secret `nomis-user-roles-api`), `APPLICATIONINSIGHTS_CONNECTION_STRING`, `API_BASE_URL_OAUTH`, `FEATURE_RECORD-LOGON-DATE`, `SPRING_PROFILES_ACTIVE=oracle` | `application-oracle.yml`, `helm_deploy/nomis-user-roles-api/values.yaml` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | HMPPS auth holder, resource server, health ping helpers | `build.gradle.kts` |
| package | Spring Boot starters (webclient, jdbc, data-jpa, oauth2-resource-server, flyway, jackson2) | Framework | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI/Swagger UI | `build.gradle.kts` |
| package | `com.oracle.database.jdbc:ojdbc11`, `org.hibernate.orm:hibernate-community-dialects` | Oracle driver; `OracleLegacyDialect` | `build.gradle.kts`, `application.yml` |
| package | `io.hypersistence:hypersistence-utils-hibernate-71` | Hibernate utilities | `build.gradle.kts` |
| package | `org.apache.commons:commons-lang3`, `org.apache.commons:commons-text`, `commons-codec:commons-codec`, `com.google.guava:guava` | Name capitalisation, SHA-1 hashing, byte helpers | `build.gradle.kts`, `config/OracleSha1PasswordEncoder.kt` |
| package | `org.flywaydb:flyway-core`, `com.h2database:h2` | Runtime only: in-memory H2 schema for the dev/test profiles | `build.gradle.kts`, `application-dev.yml` |

Callers of this API are not named in the repository. The bulk scripts in `scripts/` call it with a manually obtained HMPPS Auth token. The ADR (`doc/architecture/decisions/0002-spilt-auth-and-prison-api.md`) points to `hmpps-manage-users-api` for the reasoning behind splitting it out.
