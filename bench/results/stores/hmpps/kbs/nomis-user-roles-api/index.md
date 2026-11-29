---
title: NOMIS User Roles API
summary: Kotlin/Spring Boot REST service that manages NOMIS staff user accounts, caseloads and roles directly in the NOMIS Oracle database for HMPPS Digital Prison Services.
order: 0
sources:
  - README.md
  - AGENTS.md
  - build.gradle.kts
  - helm_deploy/nomis-user-roles-api/values.yaml
---

# NOMIS User Roles API

`nomis-user-roles-api` is a self-contained Spring Boot (Kotlin, JVM 25) microservice from the Ministry of Justice HMPPS Digital Studio. It is the API for **NOMIS user accounts**: creating general, admin and local-admin accounts for staff, linking several accounts to one staff member, managing which caseloads (prisons) a user can access, assigning DPS and NOMIS roles, and locking, unlocking, password changes and password verification.

The service has no database of its own. It maps the existing NOMIS Oracle tables (`STAFF_USER_ACCOUNTS`, `USER_ACCESSIBLE_CASELOADS`, `USER_CASELOAD_ROLES`, `OMS_ROLES`, `LOCAL_ADMIN_AUTHORITIES`, …) with JPA. Because every NOMIS login is also an Oracle schema user, it calls the NOMIS `oms_utils` PL/SQL package for account lifecycle operations and reads `DBA_USERS` / `SYS.USER$` for status and password hashes. For local development and tests, H2 in Oracle mode emulates all of this using Flyway scripts and Java stored-procedure aliases.

Callers authenticate with HMPPS Auth JWTs, and each endpoint is gated by a `ROLE_…` authority. Local System Administrators only see the users they administer. Every change is audited as an Application Insights custom event (`NURA-*`). The service runs on the MoJ Cloud Platform (Kubernetes, Helm `generic-service`) in dev, stage, preprod and prod.

**Main technologies:** Kotlin 2.4, Spring Boot (web MVC, data JPA, OAuth2 resource server, Flyway), `hmpps-kotlin-spring-boot-starter`, Hibernate with `OracleLegacyDialect`, Oracle `ojdbc11`, H2, springdoc-openapi, Application Insights, Gradle, Docker, Helm, GitHub Actions.

```mermaid
flowchart LR
  clients["DPS applications and<br/>HMPPS Auth sign-in"]
  ops["Ops bulk scripts"]
  api["nomis-user-roles-api"]
  auth["HMPPS Auth (JWKS)"]
  nomis[("NOMIS Oracle DB<br/>tables + oms_utils")]
  ai["Application Insights"]
  clients -->|"REST + JWT"| api
  ops -->|"REST + JWT"| api
  api -->|"verify tokens"| auth
  api -->|"JDBC"| nomis
  api -->|"NURA-* events"| ai
```

## Pages

- [Architecture](architecture.md): C4-style view of nomis-user-roles-api, a single Spring Boot service over the NOMIS Oracle DB: context, layers, key design decisions (Oracle schema users, oms_utils, H2 emulation) and directory map.
- [Interfaces](interfaces.md): Every REST endpoint (with required roles) that nomis-user-roles-api provides, and the NOMIS Oracle tables, procedures, HMPPS Auth and libraries it consumes.
- [User accounts (UserService)](components/user-accounts.md): How UserService creates and links general/admin/local-admin NOMIS accounts, manages caseloads and roles, locks/unlocks, changes passwords and authenticates, plus error-code mapping.
- [User search and download](components/user-search.md): How GET /users, /users/download and /users/download/admins filter NOMIS users (UserFilter, UserSpecification), LSA scoping, sorting, and the two-step ID paging used for performance.
- [Roles catalogue and bulk reassignment](components/roles.md): RoleService (CRUD over OMS_ROLES, DPS vs NOMIS roles, admin-only roles) and RoleAssignmentsService, which bulk-maps users holding NOMIS roles at prisons onto DPS roles.
- [Staff job classification](components/staff-job-classification.md): How PUT /agency/{agencyId}/staff-members/{staffId}/staff-role/{staffRole} creates or updates STAFF_LOCATION_ROLES rows, validates against REFERENCE_CODES and expires older entries.
- [NOMIS database access](components/nomis-database-access.md): How the service talks to NOMIS Oracle: JPA mapping conventions, oms_utils procedure calls, DBA_USERS/SYS.USER$ access, Oracle SHA-1 password check, and the H2 emulation used in dev and tests.
- [Data model](data-model.md): The NOMIS tables nomis-user-roles-api maps (staff, user accounts, caseloads, roles, local admin authorities, DBA_USERS), their keys and relationships, with an ER diagram and special constants.
- [Runtime flows](flows.md): Sequence diagrams for the key scenarios: request authorisation, creating a general user (staff row, caseloads, Oracle schema user), sign-in support (authenticate, record logon), and DPS role assignment.
- [Development, CI and deployment](development.md): How to build, run (dev profile on H2, port 8082), and test nomis-user-roles-api; its GitHub Actions pipeline, Helm environments (dev/stage/preprod/prod), configuration and ops scripts.
- [Glossary](glossary.md): NOMIS/DPS domain terms used in nomis-user-roles-api: caseload, NWEB, CADM_I, DPS vs NOMIS role, LSA and local admin authority, general vs admin account, NURA events, oms_utils.
