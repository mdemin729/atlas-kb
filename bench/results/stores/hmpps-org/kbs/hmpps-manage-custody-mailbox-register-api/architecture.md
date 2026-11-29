---
title: Architecture
summary: Context, module structure, design decisions and directory layout of the Kotlin/Spring Boot mailbox register API.
order: 10
sources:
  - build.gradle.kts
  - src/main/resources/application.yml
  - src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi
  - helm_deploy/hmpps-manage-custody-mailbox-register-api/values.yaml
---

# Architecture

## Context

The service is a single Spring Boot application (Kotlin, JVM 25) that stores functional mailbox email addresses in PostgreSQL and exposes them via a JSON REST API. Callers authenticate with JWTs issued by HMPPS Auth; the API validates tokens against HMPPS Auth's JWKS endpoint.

```mermaid
flowchart LR
    client["HMPPS services / admin users<br/>(bearer JWT)"]
    api["hmpps-manage-custody-mailbox-register-api"]
    auth["HMPPS Auth<br/>(HMPPS_AUTH_URL)"]
    db[("PostgreSQL (RDS)")]
    ai["Azure Application Insights"]
    client -->|"REST /local-delivery-unit-mailboxes etc."| api
    api -->|"JWKS / health ping"| auth
    api -->|"JPA + Flyway"| db
    api -->|"telemetry"| ai
```

## Components

Everything lives in one deployable unit. Code is in `src/main/kotlin/uk/gov/justice/digital/hmpps/mailboxregisterapi`.

| Module | Responsibility |
|---|---|
| `mailboxes/localdeliveryunits` | LDU mailboxes: controller, service, repository, form, entity (`LocalDeliveryUnitMailbox.kt`) |
| `mailboxes/offendermanagementunits` | OMU mailboxes keyed by prison code and role (`CVL`, `HDC`) |
| `mailboxes/probationteams` | Probation teams, each linked to an LDU mailbox |
| `audit` | `AuditLog` service writing `audit_log_entries` rows for create/update/delete |
| `config` | `MailboxRegisterApiExceptionHandler` (error mapping), `OpenApiConfiguration`, `WebClientConfiguration` |
| `health` | `HmppsAuthHealthPing` health indicator named `hmppsAuth` |
| root | `PrisonCodesController`, `PrisonCode` enum, `ControllerSecurityConstants.kt`, validation response types |

Each mailbox module follows the same layered pattern: Controller → Service → Spring Data JPA Repository → entity. Controllers call `AuditLog` explicitly after the service call (see `LocalDeliveryUnitMailboxesController.kt`). See [Mailbox modules](components/mailboxes.md) and [Audit logging](components/audit.md).

## Design decisions

- **Roles via `@PreAuthorize`**: `ROLE_SYSTEM_ADMIN` allows everything; `ROLE_MAILBOXES_RO` allows reads only (`ControllerSecurityConstants.kt`).
- **Audit in controller, not in persistence layer**: audit rows record the authenticated principal (`SecurityContextHolder`), diffing `auditableFields()` of before/after entities.
- **Schema owned by Flyway**: `ddl-auto: none`; migrations in `src/main/resources/migration/common`.
- **Prison codes are a compiled-in enum** (`PrisonCode.kt`), so adding a prison requires a code change and deployment.
- **Swagger UI is off by default** and enabled in dev via `SPRINGDOC_*` env vars and `application-dev.yml`.
- **Both webflux and MVC starters** are present; the controllers are Spring MVC style (`NoResourceFoundException` from `servlet`), webflux is used for `WebClient` only.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../mailboxregisterapi` | Application code |
| `src/main/resources` | `application.yml`, `application-dev.yml`, `logback-spring.xml`, Flyway SQL |
| `src/test` | Integration tests (H2, WireMock for HMPPS Auth), audit unit tests |
| `helm_deploy` | Helm values per environment (dev/preprod/prod) |
| `.github/workflows` | CI/CD and security scans |
