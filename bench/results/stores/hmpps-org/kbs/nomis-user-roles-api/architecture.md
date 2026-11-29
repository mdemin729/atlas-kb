---
title: Architecture
summary: C4-style view of nomis-user-roles-api, a single Spring Boot service over the NOMIS Oracle DB: context, layers, key design decisions (Oracle schema users, oms_utils, H2 emulation) and directory map.
order: 10
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomisuserrolesapi
  - src/main/resources/application.yml
  - build.gradle.kts
  - helm_deploy/nomis-user-roles-api/values.yaml
  - doc/architecture/decisions/0002-spilt-auth-and-prison-api.md
  - AGENTS.md
---

# Architecture

## Context

`nomis-user-roles-api` is one deployable Spring Boot (Kotlin) service. It works on NOMIS staff user accounts, the caseloads (prisons) they can access, and the roles they hold. Other HMPPS Digital Prison Services (DPS) applications call its REST API with HMPPS Auth bearer tokens. The service has no database of its own: it reads and writes the NOMIS Oracle schema directly.

```mermaid
flowchart LR
  callers["DPS clients<br/>(user management UIs, HMPPS Auth, other APIs)"]
  scripts["Ops bulk scripts<br/>scripts/*.bash"]
  subgraph svc["nomis-user-roles-api"]
    api["Spring Boot REST API"]
  end
  auth["HMPPS Auth<br/>sign-in.hmpps.service.justice.gov.uk/auth"]
  nomis[("NOMIS Oracle DB<br/>staff, caseloads, roles,<br/>DBA_USERS, oms_utils")]
  ai["Application Insights"]
  callers -->|"HTTPS + JWT"| api
  scripts -->|"curl + JWT"| api
  api -->|"JWKS fetch, health ping"| auth
  api -->|"JDBC (JPA + native calls)"| nomis
  api -->|"custom events NURA-*"| ai
```

The repository does not name its callers. The endpoints themselves suggest who uses them. `POST /users/{username}/authenticate`, `record-sign-in`, `lock-user` and `change-password` serve a sign-in service. Account creation, roles and caseloads serve user-administration front ends. `/users/staff` (roles `USE_OF_FORCE`, `STAFF_SEARCH`) serves staff-search consumers. ADR 0002 (`doc/architecture/decisions/0002-spilt-auth-and-prison-api.md`) points to `hmpps-manage-users-api`, which explains why user/role management was split out of `prison-api` and HMPPS Auth.

## Containers and components

There is a single container, the JVM service image `ghcr.io/ministryofjustice/nomis-user-roles-api`, deployed with the HMPPS `generic-service` Helm chart. Inside it the code is a conventional layered Spring application:

```mermaid
flowchart TD
  subgraph web["resource/ (REST controllers)"]
    userRes["UserResource, MeResource"]
    acctRes["UserAccountResource,<br/>UserManagementResource"]
    clRes["UserCaseloadManagementResource"]
    roleRes["UserRoleManagementResource,<br/>RoleResource"]
    misc["StaffMemberResource,<br/>ReferenceDataResource"]
  end
  subgraph svcs["service/"]
    userSvc["UserService"]
    roleSvc["RoleService"]
    raSvc["RoleAssignmentsService"]
    staffSvc["StaffMemberService"]
    refSvc["ReferenceDataService"]
  end
  subgraph data["jpa/"]
    repos["Spring Data repositories<br/>+ UserSpecification"]
    entities["Entities (UserPersonDetail, Staff,<br/>Caseload, Role, UserGroup ...)"]
  end
  cfg["config/: exception handler,<br/>OpenAPI, OracleSha1PasswordEncoder"]
  db[("NOMIS Oracle")]
  userRes --> userSvc
  acctRes --> userSvc
  clRes --> userSvc
  roleRes --> userSvc
  roleRes --> roleSvc
  roleRes --> raSvc
  misc --> staffSvc
  misc --> refSvc
  userSvc --> repos
  roleSvc --> repos
  raSvc --> repos
  staffSvc --> repos
  refSvc --> repos
  repos --> entities
  repos --> db
  userSvc --> cfg
```

| Part | Responsibility | Page |
|---|---|---|
| `UserService` | Account creation and linking, caseload and role assignment, lock/unlock/password, user lookup and search | [User accounts](components/user-accounts.md), [User search](components/user-search.md) |
| `RoleService`, `RoleAssignmentsService` | Role catalogue CRUD and bulk NOMIS-to-DPS role reassignment | [Roles](components/roles.md) |
| `StaffMemberService` | Staff job classification (`STAFF_LOCATION_ROLES`) | [Staff job classification](components/staff-job-classification.md) |
| `jpa/` + `db/` | Mapping onto the NOMIS schema, Oracle procedure calls, H2 emulation | [NOMIS database access](components/nomis-database-access.md), [Data model](data-model.md) |
| `config/NomisUserRolesApiExceptionHandler.kt` | Maps domain exceptions to HTTP status codes and `ErrorResponse` | [User accounts](components/user-accounts.md#errors) |

## Key design decisions

### Write directly to the NOMIS schema
The service has no database of its own. Every entity maps an existing NOMIS table (`STAFF_USER_ACCOUNTS`, `USER_ACCESSIBLE_CASELOADS`, `OMS_ROLES`, …), and `spring.jpa.hibernate.ddl-auto: none` stops Hibernate from touching the schema. The physical naming strategy `jpa/UpperCaseNamingStrategy.kt` matches Oracle's upper-case identifiers, and the dialect is `OracleLegacyDialect` (`application.yml`). In production Flyway is turned off (`spring.flyway.enabled: false`). The migrations under `src/main/resources/db/migration` only build an H2 copy of the relevant NOMIS tables for the `dev` profile and for tests.

### A NOMIS user is also an Oracle database user
In NOMIS every staff login is a real Oracle schema user. The service therefore treats account lifecycle as database administration: it calls the NOMIS `oms_utils` PL/SQL package (`create_user`, `drop_user`, `lock_user`, `change_user_password`, …) through native `call` queries in `jpa/repository/UserPersonDetailRepository.kt`. It reads account status, profile and expiry from `DBA_USERS`, which is mapped as a `@SecondaryTable` of `UserPersonDetail`. Password checks read the hash from `SYS.USER$.SPARE4` and compare it with `config/OracleSha1PasswordEncoder.kt`, which reproduces Oracle's `S:` SHA-1 hash format. To run without Oracle, `db/H2OmsUtils.kt` provides Java implementations, and `V2_1__h2_create_user.sql` registers them as H2 `oms_utils.*` aliases.

### DPS roles live in a pseudo-caseload
DPS (digital) roles are NOMIS roles of type `APP` held against the special caseload `NWEB` (`DPS_CASELOAD` in `jpa/Caseload.kt`). The service adds `NWEB` to every new account. It also adds `NWEB` on demand before a DPS role is assigned (`UserService.setupCaseloadForUser`). Role and caseload types must match (`UserCaseload.addRole`).

### Local administrators scope what callers can see
Local System Administrators (LSAs) administer users through *local admin authorities* (`LOCAL_ADMIN_AUTHORITIES`, `LAA_*` tables). `UserResource.localAdministratorUsernameWhenNotCentralAdministrator()` restricts searches to users the caller administers, unless the token has `ROLE_MAINTAIN_ACCESS_ROLES_ADMIN` or `ROLE_NOMIS_MANAGE_USERS__USER_ACCOUNTS__RO`.

### Audit by telemetry, not by table
Each mutation emits an Application Insights custom event (`NURA-…`) that records the acting admin's username (`hmppsAuthenticationHolder.username`). The service writes no audit table.

### Read-heavy queries tuned by hand
Searching a large user base led to several deliberate optimisations: paging by IDs first and then fetching entities (`UserPersonDetailPageRepositoryImpl`), named entity graphs, `@BatchSize(1000)`, and a single grouped count query for DPS roles in downloads. See [User search](components/user-search.md).

## Cross-cutting runtime concerns

- **Security.** OAuth2 resource server via `hmpps-kotlin-spring-boot-starter`. Access is controlled with method-level `@PreAuthorize`. There is no local `SecurityFilterChain`.
- **Filters.** `utils/UserContextFilter.kt` saves the raw `Authorization` header in a thread-local (`UserContext`), for `utils/JwtAuthInterceptor.kt`, which no code currently uses. `utils/UserMdcFilter.kt` is meant to put the user id into the MDC and telemetry context. Its `hmppsAuthenticationHolder` and `telemetryClient` fields are hard-coded `null` and never injected, so in practice it does nothing.
- **Transactions.** Services are `@Transactional`. Entity changes such as role and caseload collection edits are flushed on commit, so most mutations have no explicit `save`.
- **Proxy handling.** `server.forward-headers-strategy: native` with an internal-proxy regex for the Kubernetes ingress.

## Directory layout

| Path | Contents |
|---|---|
| `src/main/kotlin/.../NomisUserRolesApi.kt` | Spring Boot entry point |
| `.../resource/` | REST controllers (one per API area) |
| `.../service/` | Business logic and domain exceptions |
| `.../jpa/` | Entities; `jpa/repository/` Spring Data repositories; `jpa/specification/UserSpecification.kt` search criteria; `jpa/transformer/` entity-to-DTO mapping |
| `.../data/` | Request/response DTOs, `data/filter/UserFilter.kt` |
| `.../config/` | Exception handler, OpenAPI, password encoder, WebClient, App Insights |
| `.../db/H2OmsUtils.kt` | H2 stand-in for Oracle `oms_utils` |
| `.../health/`, `.../utils/` | HMPPS Auth health ping; servlet filters |
| `src/main/resources/db/migration`, `db/dev` | H2 schema/reference data and dev users (not run against Oracle) |
| `helm_deploy/` | Helm chart and per-environment values |
| `scripts/` | Bash/curl scripts for bulk role and caseload changes |
| `doc/architecture/decisions/` | ADRs |
