---
title: Interfaces
summary: REST endpoints provided by the mailbox register API and the HMPPS Auth, PostgreSQL and library dependencies it consumes.
order: 15
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi
  - src/main/resources/application.yml
  - build.gradle.kts
  - helm_deploy/hmpps-manage-custody-mailbox-register-api/values.yaml
provides:
  - kind: http-endpoint
    name: "POST /local-delivery-unit-mailboxes"
    note: Admin role
  - kind: http-endpoint
    name: "GET /local-delivery-unit-mailboxes"
  - kind: http-endpoint
    name: "GET /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "PUT /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "DELETE /local-delivery-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "POST /offender-management-unit-mailboxes"
  - kind: http-endpoint
    name: "GET /offender-management-unit-mailboxes"
    note: Optional prison and role query params
  - kind: http-endpoint
    name: "GET /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "PUT /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "DELETE /offender-management-unit-mailboxes/{id}"
  - kind: http-endpoint
    name: "POST /probation-teams"
  - kind: http-endpoint
    name: "GET /probation-teams"
  - kind: http-endpoint
    name: "GET /probation-teams/{id}"
  - kind: http-endpoint
    name: "PUT /probation-teams/{id}"
  - kind: http-endpoint
    name: "DELETE /probation-teams/{id}"
  - kind: http-endpoint
    name: "GET /prison-codes"
    note: Admin role only
  - kind: http-endpoint
    name: "GET /health"
  - kind: http-endpoint
    name: "GET /info"
  - kind: datastore
    name: "audit_log_entries"
    note: Audit table in the service's own database
  - kind: service
    name: "ghcr.io/ministryofjustice/hmpps-manage-custody-mailbox-register-api"
    note: Container image
consumes:
  - kind: service
    name: "hmpps-auth"
    note: JWKS at /.well-known/jwks.json, token endpoint /oauth/token, health ping; base URL HMPPS_AUTH_URL
  - kind: datastore
    name: "PostgreSQL (rds-instance-output)"
    note: Tables local_delivery_unit_mailboxes, offender_management_unit_mailboxes, probation_teams, audit_log_entries
  - kind: package
    name: "uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter"
  - kind: package
    name: "org.springdoc:springdoc-openapi-starter-webmvc-ui"
  - kind: package
    name: "org.flywaydb:flyway-database-postgresql"
  - kind: package
    name: "org.postgresql:postgresql"
---

# Interfaces

## Provides

All endpoints return JSON. Auth is a bearer JWT from HMPPS Auth. Admin = role `MANAGE_CUSTODY_MAILBOX_REGISTER_ADMIN`; read = admin or `ROLE_MANAGE_CUSTODY_MAILBOX_REGISTER__MAILBOXES__RO` (`ControllerSecurityConstants.kt`).

| Kind | Name | Details | Evidence |
|---|---|---|---|
| http-endpoint | `POST /local-delivery-unit-mailboxes` | Create LDU mailbox, 201; admin | `mailboxes/localdeliveryunits/LocalDeliveryUnitMailboxesController.kt:34` |
| http-endpoint | `GET /local-delivery-unit-mailboxes` | List; read | same file:64 |
| http-endpoint | `GET /local-delivery-unit-mailboxes/{id}` | Get by UUID; read | same file:88 |
| http-endpoint | `PUT /local-delivery-unit-mailboxes/{id}` | Update; admin | same file:117 |
| http-endpoint | `DELETE /local-delivery-unit-mailboxes/{id}` | Delete; admin | same file:154 |
| http-endpoint | `POST /offender-management-unit-mailboxes` | Create OMU mailbox; admin | `mailboxes/offendermanagementunits/OffenderManagementUnitMailboxesController.kt:36` |
| http-endpoint | `GET /offender-management-unit-mailboxes` | List, filter `prison`, `role`; read | same file:66 |
| http-endpoint | `GET /offender-management-unit-mailboxes/{id}` | Get; read | same file:90 |
| http-endpoint | `PUT /offender-management-unit-mailboxes/{id}` | Update; admin | same file:119 |
| http-endpoint | `DELETE /offender-management-unit-mailboxes/{id}` | Delete; admin | same file:156 |
| http-endpoint | `POST /probation-teams` | Create team (needs valid LDU id); admin | `mailboxes/probationteams/ProbationTeamsController.kt:34` |
| http-endpoint | `GET /probation-teams` | List; read | same file:101 |
| http-endpoint | `GET /probation-teams/{id}` | Get; read | same file:125 |
| http-endpoint | `PUT /probation-teams/{id}` | Update; admin | same file:64 |
| http-endpoint | `DELETE /probation-teams/{id}` | Delete; admin | same file:154 |
| http-endpoint | `GET /prison-codes` | `{prisons: {code: name}}`; admin | `PrisonCodesController.kt:20` |
| http-endpoint | `GET /health`, `GET /info` | Actuator at base path `/` | `src/main/resources/application.yml` |
| other | Swagger UI / OpenAPI docs | Enabled only in dev (`springdoc.*`) | `application-dev.yml`, `helm_deploy/values-dev.yaml` |
| datastore | `audit_log_entries` | Owned DB table | `migration/common/V3__Create_Audit_Log_Entries.sql` |
| service | container image | Published to ghcr | `.github/workflows/pipeline.yml` |

## Consumes

| Kind | Name | Details | Evidence |
|---|---|---|---|
| service | `hmpps-auth` | JWT validation via `${hmpps-auth.url}/.well-known/jwks.json`; client-credentials registration; health ping `hmppsAuth` | `application.yml`, `health/HealthPingCheck.kt` |
| datastore | PostgreSQL via secret `rds-instance-output` | `DB_SERVER`, `DB_NAME`, `DB_USER`, `DB_PASS`; `sslmode=verify-full` | `application.yml`, `helm_deploy/.../values.yaml` |
| package | `uk.gov.justice.service.hmpps:hmpps-kotlin-spring-boot-starter` | Auth, health, `ErrorResponse` | `build.gradle.kts` |
| package | `org.springdoc:springdoc-openapi-starter-webmvc-ui` | OpenAPI | `build.gradle.kts` |
| package | `org.flywaydb:flyway-database-postgresql` | Migrations | `build.gradle.kts` |
| package | `org.postgresql:postgresql` | JDBC driver | `build.gradle.kts` |
| other | Config: `HMPPS_AUTH_URL`, `client.creds.client.id`, `client.creds.client.secret`, `APPLICATIONINSIGHTS_CONNECTION_STRING` | Names only | `application.yml`, `values.yaml` |

The service is not seen calling any other HMPPS API; the OAuth client registration exists but no outbound client uses it in this repo.
