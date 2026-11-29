---
title: Interfaces
summary: Every HTTP endpoint, SNS domain event and datastore hmpps-prison-users-api provides, and the auth, database, SNS and library dependencies it consumes, with required roles.
order: 20
provides:
  - kind: http-endpoint
    name: "GET /users/basic/{username}"
    note: Basic user details; any of four roles
  - kind: http-endpoint
    name: "POST /users/basic/find-by-usernames"
    note: Bulk basic details by username list
  - kind: http-endpoint
    name: "GET /users/{username}"
    note: Full account details with roles
  - kind: http-endpoint
    name: "GET /users/{username}/caseloads"
  - kind: http-endpoint
    name: "GET /users/{username}/administered-by/{localAdministratorUsername}"
    note: Needs ROLE_MAINTAIN_ACCESS_ROLES
  - kind: http-endpoint
    name: "PUT /users/{username}/unlock-user"
    note: Needs ROLE_MANAGE_NOMIS_USER_ACCOUNT; publishes prison-users.user.account.unlocked
  - kind: http-endpoint
    name: "PUT /users/{username}/change-name"
    note: Needs ROLE_MAINTAIN_ACCESS_ROLES_ADMIN; publishes prison-users.user.name.updated
  - kind: http-endpoint
    name: "PUT /users/{username}/change-email"
    note: text/plain body; needs ROLE_MAINTAIN_ACCESS_ROLES_ADMIN
  - kind: http-endpoint
    name: "POST /users/{username}/record-sign-in"
    note: Needs ROLE_MANAGE_NOMIS_USER_ACCOUNT
  - kind: http-endpoint
    name: "PUT /sync/user/{legacyStaffId}"
    note: Needs ROLE_PRISON_USERS_API__SYNC__RW
  - kind: http-endpoint
    name: "DELETE /sync/user/{legacyStaffId}"
    note: Needs ROLE_PRISON_USERS_API__SYNC__RW
  - kind: http-endpoint
    name: "GET /reconciliation/user/{legacyStaffId}"
    note: Needs ROLE_PRISON_USERS_API__MIGRATION__RW
  - kind: http-endpoint
    name: "GET /reference-data/caseloads"
  - kind: topic
    name: "prison-users.user.account.unlocked"
  - kind: topic
    name: "prison-users.user.name.updated"
  - kind: topic
    name: "prison-users.user.email.updated"
  - kind: topic
    name: "prison-users.user.logon.date.recorded"
  - kind: datastore
    name: "prison-users PostgreSQL database"
    note: Owned schema, tables users, user_account, caseloads etc.
consumes:
  - kind: service
    name: "HMPPS Auth"
    note: JWKS at ${hmpps-auth.url}/.well-known/jwks.json (HMPPS_AUTH_URL)
  - kind: topic
    name: "domainevents"
    note: SNS topic id for hmpps-domain-events (HMPPS_SQS_TOPICS_DOMAINEVENTS_ARN)
  - kind: datastore
    name: "prison-users PostgreSQL database"
    note: RDS instance from secret rds-instance-output
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter"
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "net.javacrumbs.shedlock:shedlock-spring"
  - kind: package
    name: "org.hibernate.orm:hibernate-envers"
  - kind: package
    name: "org.flywaydb:flyway-core"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
---

# Interfaces

All endpoints require a bearer JWT issued by HMPPS Auth; roles are checked with `@PreAuthorize`. Errors use the `ErrorResponse` body (`status`, `errorCode`, `userMessage`, `developerMessage`) from `config/PrisonUsersApiExceptionHandler.kt`.

## Provides

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `GET /users/basic/{username}` | Any of ROLE_MAINTAIN_ACCESS_ROLES_ADMIN, ROLE_MAINTAIN_ACCESS_ROLES, ROLE_MANAGE_NOMIS_USER_ACCOUNT, ROLE_VIEW_NOMIS_STAFF_DETAILS; 404 if absent | `resource/UserResource.kt:30` |
| http-endpoint | `POST /users/basic/find-by-usernames` | Body: JSON list of usernames; returns map username to basic details; same roles | `resource/UserResource.kt:72` |
| http-endpoint | `GET /users/{username}` | Account details incl. roles; same four roles | `resource/UserResource.kt:109` |
| http-endpoint | `GET /users/{username}/administered-by/{localAdministratorUsername}` | Returns `UserAdministeredBy`; false if either user missing; ROLE_MAINTAIN_ACCESS_ROLES | `resource/UserResource.kt:156` |
| http-endpoint | `GET /users/{username}/caseloads` | Caseloads (DPS caseload removed); ROLE_MAINTAIN_ACCESS_ROLES_ADMIN / ROLE_MAINTAIN_ACCESS_ROLES / ROLE_VIEW_NOMIS_STAFF_DETAILS | `resource/UserCaseloadManagementResource.kt:29` |
| http-endpoint | `PUT /users/{username}/unlock-user` | Sets user ACTIVE and account OPEN; ROLE_MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:40` |
| http-endpoint | `PUT /users/{username}/change-name` | JSON `{firstName,lastName}` (`^[A-Za-z'-]{1,35}$`); ROLE_MAINTAIN_ACCESS_ROLES_ADMIN | `resource/UserManagementResource.kt:91` |
| http-endpoint | `PUT /users/{username}/change-email` | `text/plain` body validated with `@Email`; replaces all emails with one primary | `resource/UserManagementResource.kt:151` |
| http-endpoint | `POST /users/{username}/record-sign-in` | Writes last logon date; ROLE_MANAGE_NOMIS_USER_ACCOUNT | `resource/UserManagementResource.kt:212` |
| http-endpoint | `PUT /sync/user/{legacyStaffId}` | Upsert full user graph from NOMIS (`PrisonUserSyncRequest`); returns `PrisonUserSyncResponse`; ROLE_PRISON_USERS_API__SYNC__RW | `resource/SyncResource.kt:28` |
| http-endpoint | `DELETE /sync/user/{legacyStaffId}` | Deletes user and linked data; 204; same role | `resource/SyncResource.kt:79` |
| http-endpoint | `GET /reconciliation/user/{legacyStaffId}` | Full migrated view for comparison; ROLE_PRISON_USERS_API__MIGRATION__RW | `resource/ReconciliationResource.kt:25` |
| http-endpoint | `GET /reference-data/caseloads` | Active general caseloads; no `@PreAuthorize` | `resource/ReferenceDataResource.kt:18` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at root path; `/health/liveness` and readiness probes enabled | `src/main/resources/application.yml:71` |
| http-endpoint | `GET /example/time` | Template leftover, role ROLE_TEMPLATE_KOTLIN__UI | `ExampleResource.kt:15` |
| topic | `prison-users.user.account.unlocked` | Domain event, version 1; additionalInformation `{userId, legacyStaffId, username}` | `service/SnsService.kt:93` |
| topic | `prison-users.user.name.updated` | Same payload shape | `service/SnsService.kt:97` |
| topic | `prison-users.user.email.updated` | Same payload shape | `service/SnsService.kt:101` |
| topic | `prison-users.user.logon.date.recorded` | Same payload shape | `service/SnsService.kt:105` |
| datastore | `prison-users PostgreSQL database` | Owned by this service; schema in Flyway `db/prison-users` | `src/main/resources/db/prison-users/V1_0__create_tables.sql` |
| other | Swagger UI / OpenAPI docs | Disabled by default; enabled in dev via `SPRINGDOC_*` env | `helm_deploy/values-dev.yaml` |

Events are described in `async-api.yml` (channel `hmpps-domain-events`, SNS binding name `domainevents`; message schemas referenced from the `ministryofjustice/hmpps-domain-events` repository).

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | HMPPS Auth | JWT validation through JWKS `${hmpps-auth.url}/.well-known/jwks.json`; env `HMPPS_AUTH_URL` | `src/main/resources/application.yml:24` |
| topic | `domainevents` (SNS, `hmpps-domain-events`) | Looked up by `hmppsQueueService.findByTopicId("domainevents")`; ARN from secret `hmpps-domain-events-topic` key `topic_arn` | `service/SnsService.kt:24`, `helm_deploy/hmpps-prison-users-api/values.yaml:51` |
| datastore | PostgreSQL via RDS | Env `SPRING_DATASOURCE_ENDPOINT/NAME/USERNAME/PASSWORD` from secret `rds-instance-output`; H2 in `dev` profile | `helm_deploy/values-dev.yaml:16`, `application-dev.yml` |
| service | Application Insights | `APPLICATIONINSIGHTS_CONNECTION_STRING` from secret `hmpps-prison-users-api-application-insights` | `helm_deploy/hmpps-prison-users-api/values.yaml:44` |
| service | Envoy HTTPS proxy | `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` from secret `hmpps-envoy-https-proxy-env` | `helm_deploy/hmpps-prison-users-api/values.yaml:46` |
| package | `uk.gov.justice.service.hmpps:hmpps-sqs-spring-boot-starter` | SNS publishing (7.6.0) | `build.gradle.kts:8` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | Auth, `HmppsAuthenticationHolder` (3.1.0) | `build.gradle.kts:9` |
| package | `net.javacrumbs.shedlock:shedlock-spring` | Lock for scheduled cleanup | `build.gradle.kts:24` |
| package | `org.hibernate.orm:hibernate-envers` | Auditing | `build.gradle.kts:28` |
| package | `org.flywaydb:flyway-core` | Migrations | `build.gradle.kts:23` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI | `build.gradle.kts:16` |
