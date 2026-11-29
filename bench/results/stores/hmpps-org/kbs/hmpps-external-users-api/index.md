---
title: HMPPS External Users API
summary: Kotlin/Spring WebFlux REST API that manages HMPPS external (auth-source) users, their groups and roles, roles themselves and the email-domain allow list, directly on the hmpps-auth database.
order: 0
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - helm_deploy/hmpps-external-users-api/values.yaml
---

# HMPPS External Users API

`hmpps-external-users-api` is the HMPPS (His Majesty's Prison and Probation Service) service for administering **external users**. These are people outside the prison and probation core systems whose accounts are held in HMPPS Auth itself (`source = 'auth'`). The API lets authorised admins create, search, enable, disable and edit those users. It also maintains their group memberships and roles, and manages groups, child groups, roles (with admin types), and the list of email domains that external users may belong to.

The service is part of an ongoing migration of user data and endpoints out of `hmpps-auth`. It has no database of its own: it reads and writes hmpps-auth's Postgres database `auth-db` over R2DBC, and validates bearer tokens issued by hmpps-auth. Authorisation has two tiers. Endpoint roles come first, and then group managers are confined to users who share one of their groups. Every admin action is recorded as an Application Insights event, and role additions are also published to the HMPPS audit SQS queue.

Main technologies: Kotlin 2.4 on Java 25, Spring Boot WebFlux with Kotlin coroutines, Spring Data R2DBC (Postgres), Spring Security OAuth2 resource server, springdoc OpenAPI, `hmpps-sqs-spring-boot-starter` (audit), Application Insights and OpenTelemetry. It is deployed by Helm (`generic-service`) on the MoJ Cloud Platform, and the image is published to `ghcr.io/ministryofjustice/hmpps-external-users-api`.

```mermaid
flowchart LR
  clients["Admin front ends and services<br/>(JWT from hmpps-auth)"]
  api["hmpps-external-users-api"]
  auth["hmpps-auth<br/>(JWKS)"]
  db[("auth-db<br/>Postgres")]
  sqs["HMPPS audit SQS queue"]
  ai["Application Insights"]
  clients -->|"REST /users /groups /roles /email-domains"| api
  api -->|"validate tokens"| auth
  api -->|"R2DBC"| db
  api -->|"ADD_ROLE"| sqs
  api -->|"telemetry events"| ai
```

## Pages

- [Architecture](architecture.md): C4-style view of the External Users API covering context (hmpps-auth, auth-db, audit SQS), the controller/service/repository layering, key design decisions, and how packages map to them.
- [Interfaces](interfaces.md): Every HTTP endpoint the service exposes (with required roles), plus what it consumes: the shared auth-db Postgres, the hmpps-auth JWKS, the audit SQS queue and App Insights.
- [Access control](components/access-control.md): How a request is authorised: JWT validation against hmpps-auth, authority extraction, `@PreAuthorize` role checks, and the `MaintainUserCheck` group-overlap rules for group managers and IMS maintainers.
- [Dynamic user and role search](components/dynamic-search.md): How `GET /users/search` and `GET /roles[/paged]` build SQL strings with `UserFilter` and `RoleFilter`, run them through `DatabaseClient`, and the escaping and sorting caveats of that approach.
- [Data model](data-model.md): Tables of the shared auth-db schema used by this API, their entity classes, and how the Flyway migrations are used locally only.
- [Runtime flows](flows.md): Sequence diagrams for creating a user, adding a user to a group (with automatic roles and the `ADD_ROLE` audit), adding roles, enable/disable, deleting a group, and email-domain validation.
- [Development, testing and deployment](development.md): Build, run and test locally (Java 25, Postgres auth-db, LocalStack SQS), the Spring profiles, the GitHub Actions pipeline and the Helm deployment to dev/stage/preprod/prod.
- [Glossary](glossary.md): HMPPS and project terms (external user, auth source, group manager, child group, assignable vs automatic roles, admin types, CRS groups, IMS) and the telemetry event names.
