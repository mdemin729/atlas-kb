---
title: HMPPS user management
summary: HMPPS services, admin UI and shared libraries that manage staff and external user accounts, roles, groups and caseloads across HMPPS Auth and NOMIS, with token revocation checks and central audit.
order: 0
sources:
  - hmpps-manage-users/index.md
  - hmpps-manage-users-api/index.md
  - hmpps-external-users-api/index.md
  - nomis-user-roles-api/index.md
  - token-verification-api/index.md
  - hmpps-audit-api/index.md
  - hmpps-kotlin-lib/index.md
  - hmpps-spring-boot-sqs/index.md
  - hmpps-typescript-lib/index.md
---

# HMPPS user management

HMPPS administrators use this system to manage the accounts that sign in through HMPPS Auth. These include:

- DPS/NOMIS prison staff, with their roles, caseloads and linked admin accounts;
- external users, with their groups and roles;
- the role catalogue and the email-domain allow list;
- the environment allow list;
- bulk role additions.

Administrators work in one web UI, `hmpps-manage-users`. The UI sends every call to an orchestration API, `hmpps-manage-users-api`. That API passes the work to two systems-of-record APIs: `hmpps-external-users-api`, which works on HMPPS Auth's `auth-db`, and `nomis-user-roles-api`, which works on the NOMIS Oracle DB.

Two platform services complete the picture. `token-verification-api` lets clients check that an HMPPS Auth token has not been revoked. `hmpps-audit-api` stores the audit events that the parts publish to SQS. Three shared libraries (Kotlin security, Kotlin SQS and TypeScript runtime packages) underpin the services.

This wiki follows the C4 model. These pages cover the context and container levels, and each part's own knowledge base is the component level.

## System context

```mermaid
flowchart LR
  admins["HMPPS administrators"]
  others["Other HMPPS services"]
  subgraph sys["HMPPS user management"]
    ui["hmpps-manage-users"]
    mua["hmpps-manage-users-api"]
    ext["hmpps-external-users-api"]
    nura["nomis-user-roles-api"]
    tva["token-verification-api"]
    audit["hmpps-audit-api"]
  end
  auth["HMPPS Auth"]
  authdb[("auth-db")]
  nomisdb[("NOMIS Oracle")]
  ext2["Delius, GOV.UK Notify"]
  admins --> ui
  others -->|"lookups, token checks, audit events"| sys
  ui --> mua
  ui --> tva
  mua --> ext
  mua --> nura
  ext --> authdb
  nura --> nomisdb
  mua --> auth
  mua --> ext2
  auth -->|"register / revoke tokens"| tva
  ui -.->|"audit via SQS"| audit
```

Details are on [System context](system-context.md) and [Containers](containers.md).

## Parts

| Part | Responsibility | Knowledge base |
|---|---|---|
| `hmpps-manage-users` | Express/Nunjucks admin UI. Handles sign-in, role guards, forms, CSV downloads and audit events. It has no database and sends all data calls to `hmpps-manage-users-api` | [hmpps-manage-users](../hmpps-manage-users/index.md) |
| `hmpps-manage-users-api` | Orchestration API across external users, NOMIS, Delius and Azure users. Writes roles to two systems. Runs SQS-driven bulk role jobs | [hmpps-manage-users-api](../hmpps-manage-users-api/index.md) |
| `hmpps-external-users-api` | Manages external users, groups, roles and email domains directly in HMPPS Auth's `auth-db` | [hmpps-external-users-api](../hmpps-external-users-api/index.md) |
| `nomis-user-roles-api` | Manages NOMIS staff accounts, caseloads and roles directly in the NOMIS Oracle DB | [nomis-user-roles-api](../nomis-user-roles-api/index.md) |
| `token-verification-api` | Redis allow-list of HMPPS Auth token ids. Serves `POST /token/verify` and session revocation | [token-verification-api](../token-verification-api/index.md) |
| `hmpps-audit-api` | Consumes audit events from SQS into Postgres (optionally S3/Athena) and serves role-protected search | [hmpps-audit-api](../hmpps-audit-api/index.md) |
| `hmpps-kotlin-lib` | Spring Boot starter for JWT resource servers, HMPPS Auth web clients, health pings and SAR endpoints | [hmpps-kotlin-lib](../hmpps-kotlin-lib/index.md) |
| `hmpps-spring-boot-sqs` | Spring Boot starter for SQS/SNS clients, listeners, `HmppsAuditService` and `/queue-admin` DLQ endpoints | [hmpps-spring-boot-sqs](../hmpps-spring-boot-sqs/index.md) |
| `hmpps-typescript-lib` | npm packages for REST and HMPPS Auth/token-verification clients, health endpoints, SQS audit, Azure telemetry and tooling | [hmpps-typescript-lib](../hmpps-typescript-lib/index.md) |

## Pages

- [System context](system-context.md): C4 level 1 for HMPPS user management. Covers who uses it (administrators, other HMPPS services), the external systems it depends on (HMPPS Auth, NOMIS, Delius, Notify, AWS, Azure) and what crosses that boundary.
- [Containers](containers.md): C4 level 2. Covers the six deployable services and three shared libraries, how they are grouped, and every relationship between them with mechanism and confidence.
- [Integration](integration.md): The contracts between parts: REST APIs, the audit and bulk-job SQS queues, shared Maven/npm libraries and shared data stores. Lists providers, consumers, rejected name matches and unmatched interfaces.
- [Cross-service flows](flows.md): Sequence diagrams for sign-in with token verification, creating a DPS user, creating a DPS role, adding an external user to a group, a bulk role job, and an audit event's path into hmpps-audit-api.
- [Data ownership](data.md): Which part or external system owns each kind of user-management data (external users, NOMIS accounts, roles, email domains, allow list, bulk jobs, tokens, sessions, audit events) and how data is copied between them.
- [Cross-cutting concerns](cross-cutting.md): Shared conventions: HMPPS Auth JWTs and token propagation (user, service and system tokens), role-based authorisation, configuration from Kubernetes secrets, auditing, telemetry, health and Helm deployment.
- [Glossary](glossary.md): System-level terms such as auth source, DPS/NOMIS/Delius, external user, LSA, caseload, NWEB, admin types, groups, CRS, allow list, jti/authJwtId and audit streams, with links to the source glossaries.
