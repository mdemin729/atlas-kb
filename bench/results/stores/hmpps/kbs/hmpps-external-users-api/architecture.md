---
title: Architecture
summary: C4-style view of the External Users API - context (hmpps-auth, auth-db, audit SQS), the controller/service/repository layering, key design decisions, and how packages map to them.
order: 10
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/HmppsExternalUsersApi.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/externalusersapi/config/ResourceServerConfiguration.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-external-users-api/values.yaml
---

# Architecture

## Context

`hmpps-external-users-api` is a Kotlin / Spring Boot WebFlux service that manages **external users**: people outside the core HMPPS systems (NOMIS, nDelius) who sign in through HMPPS Auth with an account whose `source` is `auth`. According to `README.md`, the service is being split out of `hmpps-auth`. Until the split is finished it has no database of its own and reads and writes hmpps-auth's Postgres database (`auth-db`) directly.

```mermaid
flowchart LR
  admin["Admin UIs and client services<br/>(bearer JWT from hmpps-auth)"]
  subgraph ext["hmpps-external-users-api"]
    api["REST API<br/>Spring WebFlux + coroutines"]
  end
  auth["hmpps-auth<br/>(token issuer, JWKS)"]
  authdb[("auth-db<br/>Postgres, owned by hmpps-auth")]
  sqs["SQS audit queue<br/>(hmpps-sqs 'audit')"]
  ai["Azure Application Insights"]

  admin -->|"HTTPS JSON"| api
  api -->|"GET /.well-known/jwks.json"| auth
  api -->|"R2DBC read/write"| authdb
  auth -->|"also reads/writes"| authdb
  api -->|"ADD_ROLE audit events"| sqs
  api -->|"custom events, traces"| ai
```

Which clients call the API is not recorded in this repository. The role names it checks give a hint: `ROLE_MAINTAIN_OAUTH_USERS` and `ROLE_AUTH_GROUP_MANAGER` belong to user-administration front ends, and `ROLE_CONTRACT_MANAGER_VIEW_GROUP` to CRS contract tooling. The service makes no outbound business HTTP calls. Its only HTTP dependency is the JWKS lookup that validates tokens.

## Containers and components

The repository is one deployable unit: a Spring Boot jar packaged into the `ghcr.io/ministryofjustice/hmpps-external-users-api` image and deployed by Helm (`generic-service` chart, 4 replicas by default) to the MoJ Cloud Platform. Inside it the code follows a strict three-layer structure:

```mermaid
flowchart TD
  subgraph web["resource (WebFlux controllers)"]
    uc["UserController"]
    urc["UserRoleController"]
    ugc["UserGroupController"]
    gc["GroupsController / ChildGroupsController"]
    rc["RoleController"]
    edc["EmailDomainController / ValidationController"]
  end
  subgraph svc["service"]
    us["UserService / UserSearchService / CreateUserService"]
    urs["UserRoleService"]
    ugs["UserGroupService"]
    gs["GroupsService / ChildGroupsService"]
    rs["RoleService"]
    eds["EmailDomainService / VerifyEmailDomainService"]
  end
  muc["security.MaintainUserCheck"]
  facade["config.AuthenticationFacade"]
  subgraph repo["repository (Spring Data R2DBC + DatabaseClient)"]
    crud["CoroutineCrudRepository interfaces"]
    dyn["UserSearchRepository / RoleSearchRepository<br/>(UserFilter, RoleFilter SQL builders)"]
  end
  db[("auth-db")]

  uc --> us
  urc --> urs
  ugc --> ugs
  gc --> gs
  rc --> rs
  edc --> eds
  us --> muc
  urs --> muc
  ugs --> muc
  gs --> muc
  muc --> facade
  svc --> repo
  repo --> db
```

| Layer | Package | Responsibility |
|---|---|---|
| Web | `resource` | `@RestController`s with `@PreAuthorize` role checks, request DTOs with Jakarta validation, response DTOs (`UserDto`, `RoleDetailsDto`, `resource/data/*`). |
| Service | `service` | Business rules: uniqueness, which roles and groups a caller may assign, auto-assigning group roles, telemetry and audit. Class-level `@Transactional(readOnly = true)`, with `@Transactional` on each mutating method. |
| Security | `security`, `config` | `MaintainUserCheck` (group-overlap authorisation), `AuthSource`, `AuthAwareTokenConverter`, `AuthenticationFacade`, `ResourceServerConfiguration`. See [Access control](components/access-control.md). |
| Persistence | `repository`, `repository.entity` | Spring Data R2DBC coroutine repositories with `@Query` SQL. Hand-written `DatabaseClient` repositories cover join tables and dynamic searches. See [Data model](data-model.md) and [Dynamic search](components/dynamic-search.md). |
| Errors | `config/HmppsExternalUsersApiExceptionHandler.kt` | Maps domain exceptions to `ErrorResponse{status,userMessage,developerMessage}` with 400/403/404/409/500. |
| Observability | `config/ApplicationInsightsConfiguration.kt`, `config/ClientTrackingWebFilter.kt`, `health/*` | App Insights `TelemetryClient` bean (a no-op unless the Java agent is attached). An OpenTelemetry span is tagged with `username` and `clientId` from the JWT. Actuator health and info. |

## Key design decisions

**A shared database during migration.** The service has no schema of its own in production. `spring.flyway.enabled` is `false` in `application.yml`, so in deployed environments the schema belongs to hmpps-auth and this service only reads and writes rows. The Flyway scripts under `src/main/resources/db/migration` replicate the auth schema. They run only for local and test profiles (`local-postgres`, `auth-seed`, `test`). The practical result is that two services write the same tables. Any schema change has to be made in hmpps-auth first, and the service cannot add tables in production without coordinating with that team.

**Reactive, coroutine-only I/O.** The app runs on WebFlux/Netty. `build.gradle.kts` excludes `spring-boot-starter-web` and Tomcat, and every controller, service and repository method that touches the database is a Kotlin `suspend` function or returns a `Flow`. `AGENTS.md` asks new code to keep this style: no blocking JDBC and no `Mono`/`Flux` return types. JDBC (`spring-boot-starter-jdbc`, `postgresql`) is present only at runtime, so that Flyway can run in local and test profiles.

**Two-tier authorisation.** A coarse role check runs first (`@PreAuthorize`, with authorities taken from the JWT `authorities` claim). For a caller without `ROLE_MAINTAIN_OAUTH_USERS` (typically a group manager), a data-level rule follows: the caller must share at least one group with the target user, or belong to the target group. This keeps group managers inside their own organisations. See [Access control](components/access-control.md).

**Only `auth`-source users.** The `users` table also holds rows for other sources (`nomis`, `delius`, `azuread`, see `security/AuthSource.kt`). Repository methods default to `source = AuthSource.auth` (`repository/UserRepository.kt`), and the search SQL hard-codes `u.source = 'auth'` (`repository/UserFilter.kt`).

**Audit trail.** Every mutating admin action emits an Application Insights custom event that carries `username`/`admin`. Role additions also publish a structured `ADD_ROLE` event to the HMPPS audit SQS queue through `HmppsAuditService` (`service/UserRoleService.kt:201`). No other action publishes to the audit queue.

## Directory layout

| Path | Maps to |
|---|---|
| `src/main/kotlin/.../externalusersapi/HmppsExternalUsersApi.kt` | Spring Boot entry point |
| `.../resource/` | Web layer (controllers and DTOs) |
| `.../service/` | Service layer and domain exceptions |
| `.../security/` | `MaintainUserCheck`, `AuthSource` |
| `.../config/` | Security, OpenAPI, R2DBC, exception handler, telemetry, `EmailDomainExclusions` |
| `.../repository/`, `.../repository/entity/` | Persistence |
| `.../health/` | Actuator health and info contributors |
| `src/main/resources/application*.yml` | Configuration and profiles (see [Development](development.md)) |
| `src/main/resources/db/migration/` | Local/test copies of the auth schema and seed data |
| `helm_deploy/` | Helm chart and per-environment values |
| `.github/workflows/` | CI/CD and security scans |
| `src/test/kotlin/` | Unit tests (`*Test`) and integration tests (`*IntTest`, `integration/IntegrationTestBase.kt`) |
