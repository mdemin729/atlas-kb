---
title: Interfaces
summary: Every HTTP endpoint the External Users API exposes (with required roles), plus what it consumes - the shared auth-db Postgres, hmpps-auth JWKS, the audit SQS queue and App Insights.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/UserController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/UserRoleController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/UserGroupController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/GroupsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/ChildGroupsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/RoleController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/EmailDomainController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/resource/ValidationController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/service/UserRoleService.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-external-users-api/values.yaml
  - helm_deploy/values-dev.yaml
  - build.gradle.kts
provides:
  - kind: http-endpoint
    name: "GET /users/id/{userId}/password/present"
    note: Whether the user has a password set
  - kind: http-endpoint
    name: "GET /users/id/{userId}"
    note: External user detail by id
  - kind: http-endpoint
    name: "GET /users"
    note: Find external users by exact email
  - kind: http-endpoint
    name: "GET /users/{username}"
    note: External user detail by username
  - kind: http-endpoint
    name: "GET /users/crsgroup/{crsgroupcode}"
    note: Members of a CRS group; ROLE_CONTRACT_MANAGER_VIEW_GROUP
  - kind: http-endpoint
    name: "GET /users/search"
    note: Paged search of external users by name, roles, groups, status
  - kind: http-endpoint
    name: "GET /users/lastnames"
    note: All external usernames and last names; ROLE_VIEW_USER_DETAIL
  - kind: http-endpoint
    name: "PUT /users/id/{userId}/email"
    note: Update email and username
  - kind: http-endpoint
    name: "PUT /users/{userId}/enable"
  - kind: http-endpoint
    name: "PUT /users/{userId}/disable"
  - kind: http-endpoint
    name: "GET /users/me/assignable-groups"
  - kind: http-endpoint
    name: "POST /users/user/create"
    note: Create an external user with initial groups
  - kind: http-endpoint
    name: "GET /users/{userId}/roles"
  - kind: http-endpoint
    name: "POST /users/{userId}/roles"
    note: Add roles; publishes ADD_ROLE audit event
  - kind: http-endpoint
    name: "DELETE /users/{userId}/roles/{role}"
  - kind: http-endpoint
    name: "GET /users/{userId}/assignable-roles"
  - kind: http-endpoint
    name: "GET /users/me/searchable-roles"
  - kind: http-endpoint
    name: "GET /users/username/{username}/roles"
  - kind: http-endpoint
    name: "GET /users/{userId}/groups"
  - kind: http-endpoint
    name: "PUT /users/{userId}/groups/{group}"
  - kind: http-endpoint
    name: "DELETE /users/{userId}/groups/{group}"
  - kind: http-endpoint
    name: "GET /groups"
  - kind: http-endpoint
    name: "GET /groups/subset/crs"
  - kind: http-endpoint
    name: "GET /groups/{group}"
  - kind: http-endpoint
    name: "PUT /groups/{group}"
  - kind: http-endpoint
    name: "POST /groups"
  - kind: http-endpoint
    name: "POST /groups/{group}/roles/{role}"
  - kind: http-endpoint
    name: "DELETE /groups/{group}"
  - kind: http-endpoint
    name: "GET /groups/child/{group}"
  - kind: http-endpoint
    name: "PUT /groups/child/{group}"
  - kind: http-endpoint
    name: "DELETE /groups/child/{group}"
  - kind: http-endpoint
    name: "POST /groups/child"
  - kind: http-endpoint
    name: "POST /roles"
  - kind: http-endpoint
    name: "GET /roles"
  - kind: http-endpoint
    name: "GET /roles/paged"
  - kind: http-endpoint
    name: "GET /roles/{role}"
  - kind: http-endpoint
    name: "PUT /roles/{role}"
  - kind: http-endpoint
    name: "PUT /roles/{role}/description"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/admintype"
  - kind: http-endpoint
    name: "PUT /roles/{roleCode}/hide"
    note: Hidden from OpenAPI docs
  - kind: http-endpoint
    name: "GET /email-domains"
  - kind: http-endpoint
    name: "GET /email-domains/{id}"
  - kind: http-endpoint
    name: "POST /email-domains"
  - kind: http-endpoint
    name: "DELETE /email-domains/{id}"
  - kind: http-endpoint
    name: "GET /validate/email-domain"
    note: Is an email domain on the allow list
  - kind: service
    name: "hmpps-external-users-api"
    note: Deployed service and container image ghcr.io/ministryofjustice/hmpps-external-users-api
consumes:
  - kind: datastore
    name: "auth-db"
    note: Postgres database owned by hmpps-auth; tables users, roles, groups, child_group, user_role, user_group, group_assignable_role, email_domain
  - kind: service
    name: "hmpps-auth"
    note: JWT issuer; JWKS fetched from {API_BASE_URL_OAUTH}/.well-known/jwks.json
  - kind: http-endpoint
    name: "GET /.well-known/jwks.json"
    note: On hmpps-auth, used to validate bearer tokens
  - kind: topic
    name: "audit"
    note: hmpps-sqs audit queue (HMPPS_SQS_QUEUES_AUDIT_QUEUE_NAME); ADD_ROLE events
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-webflux"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-data-r2dbc"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-security-oauth2-resource-server"
  - kind: package
    name: "org.springframework.boot:spring-boot-starter-flyway"
  - kind: package
    name: "org.postgresql:r2dbc-postgresql"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webflux-ui"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-coroutines-reactor"
  - kind: package
    name: "org.jetbrains.kotlinx:kotlinx-serialization-json"
  - kind: package
    name: "com.google.guava:guava"
  - kind: package
    name: "org.apache.commons:commons-text"
  - kind: package
    name: "io.opentelemetry:opentelemetry-api"
---

# Interfaces

The service exposes a single REST API (Spring WebFlux, JSON) and consumes four things at run time: the shared `auth-db` Postgres database, the hmpps-auth JWKS endpoint, an SQS audit queue, and Azure Application Insights. It makes no outbound HTTP calls to other business services; the `HealthCheck` base class in `src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/health/HealthCheck.kt` is abstract and has no concrete subclass in the code.

All endpoints except `/health/**`, `/info`, `/v3/api-docs/**`, `/swagger-ui/**`, `/webjars/**`, `/favicon.ico` and `/csrf` require a valid bearer JWT (`config/ResourceServerConfiguration.kt`). The "Roles" column below is the `@PreAuthorize` expression. Where it says "authenticated", any valid token gets in, but the service layer may still restrict results. See [Access control](components/access-control.md) for the group-relationship rules that apply on top of roles.

## Provides

### Users (`resource/UserController.kt`, base path `/users`)

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/id/{userId}/password/present` | Returns a boolean showing whether the user has a password. Group-relationship check applies. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/UserController.kt:56` |
| http-endpoint | `GET /users/id/{userId}` | `UserDto` by UUID. Group-relationship check applies. Same roles | `resource/UserController.kt:102` |
| http-endpoint | `GET /users?email=` | Users whose email matches exactly (lower-cased, trimmed). Returns 204 if none. Authenticated | `resource/UserController.kt:150` |
| http-endpoint | `GET /users/{username}` | `UserDto` by username (upper-cased). Authenticated | `resource/UserController.kt:197` |
| http-endpoint | `GET /users/crsgroup/{crsgroupcode}` | Un-paged members (max 20000) of a CRS group (`INT_CR_`/`INT_SP_` prefix). Any other code returns an empty list. Roles: `CONTRACT_MANAGER_VIEW_GROUP` | `resource/UserController.kt:236` |
| http-endpoint | `GET /users/search` | Paged search. Params: `name`, `roles`, `groups`, `status` (`ACTIVE`/`INACTIVE`/`ALL`), `page`, `size`. Group managers only see their own groups. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/UserController.kt:264` |
| http-endpoint | `GET /users/lastnames` | Username and last name of every `auth`-source user. Roles: `VIEW_USER_DETAIL` | `resource/UserController.kt:319` |
| http-endpoint | `PUT /users/id/{userId}/email` | Body `EmailUpdateDto{username,email}`. Sets `verified=false`. Returns 204. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/UserController.kt:345` |
| http-endpoint | `PUT /users/{userId}/enable` | Enables the user and clears the inactive reason (see grace period in [Flows](flows.md)). Same roles | `resource/UserController.kt:397` |
| http-endpoint | `PUT /users/{userId}/disable` | Body `DeactivateReason{reason}` (4-100 chars). Same roles | `resource/UserController.kt:449` |
| http-endpoint | `GET /users/me/assignable-groups` | Groups the caller can assign: all groups for `MAINTAIN_OAUTH_USERS`, otherwise the caller's own groups. Authenticated | `resource/UserController.kt:507` |
| http-endpoint | `POST /users/user/create` | Body `CreateUser{email,firstName,lastName,groupCodes}`. Returns the new user UUID. 409 if the user already exists. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/UserController.kt:535` |

### User roles and user groups

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/{userId}/roles` | The user's roles. Roles: `MAINTAIN_OAUTH_USERS`, `AUTH_GROUP_MANAGER` or `MAINTAIN_IMS_USERS` | `resource/UserRoleController.kt:36` |
| http-endpoint | `POST /users/{userId}/roles` | Body: a list of role codes. Returns 204. Publishes an `ADD_ROLE` audit event. Same roles | `resource/UserRoleController.kt:155` |
| http-endpoint | `DELETE /users/{userId}/roles/{role}` | Returns 204. Same roles | `resource/UserRoleController.kt:88` |
| http-endpoint | `GET /users/{userId}/assignable-roles` | Roles the caller could add to this user, minus roles the user already has. Authenticated | `resource/UserRoleController.kt:233` |
| http-endpoint | `GET /users/me/searchable-roles` | Roles the caller may search by. Authenticated | `resource/UserRoleController.kt:275` |
| http-endpoint | `GET /users/username/{username}/roles` | Role set for a username. Roles: `INTEL_ADMIN`, `PCMS_USER_ADMIN`, `PF_USER_ADMIN` or `USER_PERMISSIONS__RO` | `resource/UserRoleController.kt:303` |
| http-endpoint | `GET /users/{userId}/groups?children=true` | The user's groups. By default each parent group is replaced by its child groups. Roles: `MAINTAIN_OAUTH_USERS`, `AUTH_GROUP_MANAGER` or `VIEW_USER_GROUPS` | `resource/UserGroupController.kt:36` |
| http-endpoint | `PUT /users/{userId}/groups/{group}` | Adds the user to a group and auto-assigns the group's automatic roles. Returns 204. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/UserGroupController.kt:141` |
| http-endpoint | `DELETE /users/{userId}/groups/{group}` | Removes the user from a group. A group manager cannot remove a user's last group. Returns 204. Same roles | `resource/UserGroupController.kt:84` |

### Groups and child groups

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /groups` | All groups ordered by name. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/GroupsController.kt:38` |
| http-endpoint | `GET /groups/subset/crs` | Groups whose code starts `INT_CR_` or `INT_SP_`. Roles: `CONTRACT_MANAGER_VIEW_GROUP` | `resource/GroupsController.kt:64` |
| http-endpoint | `GET /groups/{group}` | `GroupDetails` (assignable roles and children). Group managers must belong to the group. Roles: `MAINTAIN_OAUTH_USERS` or `AUTH_GROUP_MANAGER` | `resource/GroupsController.kt:90` |
| http-endpoint | `PUT /groups/{group}` | Body `GroupAmendmentDto{groupName}`. Roles: `MAINTAIN_OAUTH_USERS` | `resource/GroupsController.kt:130` |
| http-endpoint | `POST /groups` | Body `CreateGroupDto{groupCode,groupName}`. 409 if the group exists. Roles: `MAINTAIN_OAUTH_USERS` | `resource/GroupsController.kt:175` |
| http-endpoint | `POST /groups/{group}/roles/{role}` | Adds an auto-assign role to the group. Does nothing if the pair already exists. Roles: `MAINTAIN_OAUTH_USERS` | `resource/GroupsController.kt:217` |
| http-endpoint | `DELETE /groups/{group}` | Removes all members, then deletes the group. 409 if the group has child groups. Roles: `MAINTAIN_OAUTH_USERS` | `resource/GroupsController.kt:261` |
| http-endpoint | `GET /groups/child/{group}` | Child group detail. Roles: `MAINTAIN_OAUTH_USERS` | `resource/ChildGroupsController.kt:34` |
| http-endpoint | `PUT /groups/child/{group}` | Renames a child group. Roles: `MAINTAIN_OAUTH_USERS` | `resource/ChildGroupsController.kt:78` |
| http-endpoint | `DELETE /groups/child/{group}` | Deletes a child group. Roles: `MAINTAIN_OAUTH_USERS` | `resource/ChildGroupsController.kt:123` |
| http-endpoint | `POST /groups/child` | Body `CreateChildGroupDto{parentGroupCode,groupCode,groupName}`. Roles: `MAINTAIN_OAUTH_USERS` | `resource/ChildGroupsController.kt:165` |

### Roles

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /roles` | Body `CreateRoleDto{roleCode,roleName,roleDescription,adminType}`. Returns 201. 409 if the role exists. Roles: `ROLES_ADMIN` | `resource/RoleController.kt:43` |
| http-endpoint | `GET /roles?adminTypes=` | All non-hidden roles, optionally filtered by `EXT_ADM`/`DPS_ADM`/`DPS_LSA`/`IMS_HIDDEN`. Roles: `ROLES_ADMIN`, `MAINTAIN_ACCESS_ROLES_ADMIN`, `MAINTAIN_ACCESS_ROLES` or `VIEW_ADMINISTRABLE_USER_ROLES` | `resource/RoleController.kt:82` |
| http-endpoint | `GET /roles/paged` | Paged, filterable by `roleName`, `roleCode`, `adminTypes`. Sortable by `roleName`/`roleCode`. Roles: `ROLES_ADMIN` or `VIEW_ADMINISTRABLE_USER_ROLES` | `resource/RoleController.kt:112` |
| http-endpoint | `GET /roles/{role}` | `RoleDetailsDto`. Same roles as `/roles/paged` | `resource/RoleController.kt:165` |
| http-endpoint | `PUT /roles/{role}` | Body `RoleNameAmendmentDto`. Roles: `ROLES_ADMIN` | `resource/RoleController.kt:205` |
| http-endpoint | `PUT /roles/{role}/description` | Body `RoleDescriptionAmendmentDto`. Roles: `ROLES_ADMIN` | `resource/RoleController.kt:250` |
| http-endpoint | `PUT /roles/{roleCode}/admintype` | Body `RoleAdminTypeAmendmentDto`. Keeps the existing non-`DPS_LSA` types and adds `DPS_ADM` whenever `DPS_LSA` is present. Roles: `ROLES_ADMIN` | `resource/RoleController.kt:295` |
| http-endpoint | `PUT /roles/{roleCode}/hide` | Sets `hidden_date`, which excludes the role from role searches. Marked `@Hidden` in OpenAPI. Roles: `ROLES_ADMIN` | `resource/RoleController.kt:342` |

### Email domains and validation

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /email-domains` | Allowed domains, sorted. Roles: `MAINTAIN_EMAIL_DOMAINS` | `resource/EmailDomainController.kt:27` |
| http-endpoint | `GET /email-domains/{id}` | Single domain. Roles: `MAINTAIN_EMAIL_DOMAINS` | `resource/EmailDomainController.kt:31` |
| http-endpoint | `POST /email-domains` | Body `CreateEmailDomainDto{name,description}`. Returns 201. 409 if the domain exists or is excluded. Roles: `MAINTAIN_EMAIL_DOMAINS` | `resource/EmailDomainController.kt:35` |
| http-endpoint | `DELETE /email-domains/{id}` | Roles: `MAINTAIN_EMAIL_DOMAINS` | `resource/EmailDomainController.kt:47` |
| http-endpoint | `GET /validate/email-domain?emailDomain=` | `true` if the domain matches any stored `email_domain.name` LIKE pattern. Authenticated | `resource/ValidationController.kt:21` |

### Operational and deployment

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /health`, `/health/ping`, `/health/liveness`, `/health/readiness`, `GET /info` | Spring Actuator at base path `/`, unauthenticated. `/info` includes the product id (`DPS017`) | `src/main/resources/application.yml`, `health/ProductIdInfoContributor.kt` |
| http-endpoint | `GET /v3/api-docs`, `/swagger-ui/index.html` | OpenAPI. Disabled by default and enabled in the `dev` profile and the dev Helm values | `src/main/resources/application.yml`, `helm_deploy/values-dev.yaml` |
| service | `hmpps-external-users-api` | Image `ghcr.io/ministryofjustice/hmpps-external-users-api`. Hosts `external-users-api[-dev/-stage/-preprod].hmpps.service.justice.gov.uk` | `helm_deploy/hmpps-external-users-api/values.yaml`, `helm_deploy/values-*.yaml` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| datastore | `auth-db` | The hmpps-auth Postgres database, accessed directly over R2DBC (`r2dbc:postgresql://${SPRING_DATASOURCE_ENDPOINT}/${SPRING_DATASOURCE_NAME}`, SSL). Reads and writes `users`, `roles`, `groups`, `child_group`, `user_role`, `user_group`, `group_assignable_role`, `email_domain`. Credentials come from the k8s secret `hmpps-auth-rds-instance-output` | `src/main/resources/application.yml`, `helm_deploy/hmpps-external-users-api/values.yaml` |
| service | `hmpps-auth` | Issues the JWTs this API accepts. `API_BASE_URL_OAUTH` is e.g. `http://hmpps-auth.hmpps-auth-dev.svc.cluster.local/auth` (dev) or `https://sign-in-stage.hmpps.service.justice.gov.uk/auth` (stage) | `helm_deploy/values-*.yaml` |
| http-endpoint | `GET /.well-known/jwks.json` (on hmpps-auth) | `spring.security.oauth2.resourceserver.jwt.jwk-set-uri: ${api.base.url.oauth}/.well-known/jwks.json` | `src/main/resources/application.yml` |
| topic | `audit` (hmpps-sqs queue id) | `HmppsAuditService.publishEvent(what="ADD_ROLE", service="hmpps-external-users-api", subjectType="USER_ID")`. The real queue name comes from the secret `sqs-hmpps-audit-secret` as `HMPPS_SQS_QUEUES_AUDIT_QUEUE_NAME`. Locally it is `audit-queue` on LocalStack | `service/UserRoleService.kt:201`, `helm_deploy/hmpps-external-users-api/values.yaml`, `src/main/resources/application-dev.yml` |
| other | Azure Application Insights | Custom events via `TelemetryClient.trackEvent` (see [Glossary](glossary.md#telemetry-events)). Uses `APPLICATIONINSIGHTS_CONNECTION_STRING` from the secret `hmpps-external-users-api-application-insights` | `config/ApplicationInsightsConfiguration.kt`, `Dockerfile` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | Provides `HmppsAuditService` | `build.gradle.kts` |
| package | Spring Boot starters (`webflux`, `data-r2dbc`, `flyway`, `security`, `oauth2-resource-server`, `oauth2-client`, `gson`) | Runtime framework | `build.gradle.kts` |
| package | `org.postgresql:r2dbc-postgresql`, `org.postgresql:postgresql`, `org.flywaydb:flyway-database-postgresql` | DB drivers (runtime) | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webflux-ui` | OpenAPI and Swagger UI (`org.webjars:swagger-ui` pinned to 5.34.1) | `build.gradle.kts` |
| package | `kotlinx-coroutines-core`/`-reactor`, `kotlinx-serialization-json`, `guava`, `commons-text`, `opentelemetry-api`, `hibernate-reactive-core` | Libraries | `build.gradle.kts` |

### Required configuration (names only)

| Variable / property | Purpose | Source |
|---|---|---|
| `SPRING_DATASOURCE_ENDPOINT`, `SPRING_DATASOURCE_NAME`, `SPRING_R2DBC_USERNAME`, `SPRING_R2DBC_PASSWORD` | auth-db connection | secret `hmpps-auth-rds-instance-output` |
| `API_BASE_URL_OAUTH` (`api.base.url.oauth`) | hmpps-auth base URL for JWKS | `helm_deploy/values-*.yaml` |
| `HMPPS_SQS_QUEUES_AUDIT_QUEUE_NAME`, `HMPPS_SQS_USE_WEB_TOKEN` | Audit queue | secret `sqs-hmpps-audit-secret`, `values.yaml` |
| `APPLICATIONINSIGHTS_CONNECTION_STRING`, `APPLICATIONINSIGHTS_CONFIGURATION_FILE` | Telemetry | secret / `values.yaml` |
| `application.email.domain.exclude` | Public email domains that can never be allow-listed | `application.yml` |
| `application.authentication.disable.login-days` (90) | Inactivity threshold used when re-enabling users | `application.yml` |
