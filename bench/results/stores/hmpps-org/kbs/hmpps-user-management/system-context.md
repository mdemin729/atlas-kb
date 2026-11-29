---
title: System context
summary: C4 level 1 for HMPPS user management - who uses it (administrators, other HMPPS services), the external systems it depends on (HMPPS Auth, NOMIS, Delius, Notify, AWS, Azure) and what crosses that boundary.
order: 10
sources:
  - hmpps-manage-users/index.md
  - hmpps-manage-users/architecture.md
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users-api/architecture.md
  - hmpps-manage-users-api/interfaces.md
  - hmpps-external-users-api/architecture.md
  - nomis-user-roles-api/architecture.md
  - token-verification-api/architecture.md
  - hmpps-audit-api/architecture.md
---

# System context

This page treats "HMPPS user management" as one box and describes what sits around it. For the parts inside the box, see [Containers](containers.md).

## What the system does

The system lets HMPPS administrators manage staff and external user accounts that sign in through HMPPS Auth:

- **DPS/NOMIS prison staff:** accounts, roles, caseloads, email, enable/disable and linked admin accounts.
- **External users** (no NOMIS or nDelius account): their groups and roles.
- **Reference data:** the role catalogue, the email-domain allow list and the environment allow list.
- **Bulk role additions:** a CSV of users, applied asynchronously.

See [hmpps-manage-users › Index](../hmpps-manage-users/index.md) and [hmpps-manage-users-api › Index](../hmpps-manage-users-api/index.md).

The system also provides two platform services that other HMPPS services use:

- **token revocation checks**, through `token-verification-api` ([token-verification-api › Index](../token-verification-api/index.md));
- **central audit storage and search**, through `hmpps-audit-api` ([hmpps-audit-api › Index](../hmpps-audit-api/index.md)).

The system also contains three shared libraries that its services are built on (see [Containers](containers.md#shared-libraries)).

## Context diagram

```mermaid
flowchart LR
  admins["HMPPS administrators<br/>LSA, central admin,<br/>group manager, roles admin"]
  otherSvcs["Other HMPPS services<br/>lookups, role checks,<br/>token checks, audit producers"]
  sys["HMPPS user management<br/>UI, user APIs, token verification, audit"]
  auth["HMPPS Auth<br/>sign-in, JWT issuer, JWKS"]
  authdb[("auth-db<br/>Postgres owned by HMPPS Auth")]
  nomisdb[("NOMIS Oracle DB")]
  delius["hmpps-auth-and-delius<br/>Delius users"]
  notify["GOV.UK Notify"]
  aws["AWS SQS, S3, Athena, RDS,<br/>ElastiCache"]
  azure["Azure Application Insights"]
  admins -->|"browser, HTTPS"| sys
  otherSvcs -->|"REST + JWT, SQS audit events"| sys
  sys -->|"OAuth2 login, tokens, JWKS, /api/*"| auth
  auth -->|"registers and revokes tokens"| sys
  sys -->|"R2DBC read/write"| authdb
  sys -->|"JDBC, oms_utils"| nomisdb
  sys -->|"GET /user/{username}"| delius
  sys -->|"emails"| notify
  sys -->|"queues, archive, stores"| aws
  sys -->|"telemetry"| azure
```

## People

| Actor | What they do with the system | Evidence |
|---|---|---|
| Administrators (prison LSAs, central admins, group managers, roles admins) | Use the `hmpps-manage-users` web UI at `manage-users.hmpps.service.justice.gov.uk`. The tiles and routes they see depend on their HMPPS Auth roles | [hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md), [hmpps-manage-users › Authorisation](../hmpps-manage-users/authorisation.md) |
| Operators | Run the bulk role and caseload scripts against `nomis-user-roles-api`, and the email-sync scripts in `hmpps-manage-users-api` | [nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md), [hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md) |

## External systems

| External system | Direction | What crosses the boundary | Used by | Evidence |
|---|---|---|---|---|
| HMPPS Auth (`hmpps-auth`) | outbound and inbound | Browser OAuth2 login (`/oauth/authorize`, `POST /oauth/token`). JWKS (`/.well-known/jwks.json`) used by every API to validate tokens. Client-credentials tokens. REST `/api/*` for Azure users, emails, password tokens, user search and the allowlist. Inbound: HMPPS Auth registers and revokes token ids in `token-verification-api` (`POST /token`, `POST /token/refresh`, `DELETE /token`) | All deployable parts | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md), [token-verification-api › Architecture](../token-verification-api/architecture.md) |
| `auth-db` (HMPPS Auth Postgres) | outbound | Direct R2DBC reads and writes of `users`, `roles`, `groups`, `child_group`, `user_role`, `user_group`, `group_assignable_role` and `email_domain`. HMPPS Auth owns the schema | `hmpps-external-users-api` | [hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md) |
| NOMIS Oracle database | outbound | JPA reads and writes on `STAFF_USER_ACCOUNTS`, `USER_ACCESSIBLE_CASELOADS`, `OMS_ROLES` and related tables. Calls to the `oms_utils` PL/SQL package. Reads of `DBA_USERS` and `SYS.USER$` | `nomis-user-roles-api` | [nomis-user-roles-api › Interfaces](../nomis-user-roles-api/interfaces.md) |
| `hmpps-auth-and-delius` | outbound | `GET /user/{username}` for probation (Delius) users. Delius role codes are mapped to HMPPS roles | `hmpps-manage-users-api` | [hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md) |
| GOV.UK Notify | outbound | Initial-password and verify-email emails, with links back to HMPPS Auth | `hmpps-manage-users-api` | [hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md) |
| AWS (SQS, RDS Postgres, S3, Athena/Glue, ElastiCache) | outbound | Audit and bulk-job queues, the bulk-job and audit databases, the Parquet audit archive, and the Redis stores for sessions and tokens | Several | [Containers](containers.md), [Data ownership](data.md) |
| Azure Application Insights | outbound | Traces, custom events (for example `NURA-*`, `ExternalUserCreated`, `hmpps-audit`) and logs | All deployable parts | [Cross-cutting concerns](cross-cutting.md#observability) |
| Other HMPPS services | inbound | REST lookups on `hmpps-manage-users-api` (for example `GET /users/{username}`, `GET /users/search`, `POST /users/has-role`). Token checks on `POST /token/verify`. Audit events on the shared audit queues. Calls to `nomis-user-roles-api` sign-in endpoints | Several | See below |
| DPS Core UI, ServiceNow | links only | The UI links to the DPS home page (`DPS_ENDPOINT_URL`). For centrally managed roles it shows a ServiceNow link | `hmpps-manage-users` | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |

## Inbound callers the sources do not name

Several parts are clearly built for callers outside this system, but none of the sources names them:

- `hmpps-manage-users-api` rate-limits `/users/search` and `/users/has-role` at the ingress, which suggests heavy machine-to-machine use. "Which other services call it cannot be determined from this repository" ([hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md)).
- `nomis-user-roles-api` exposes `POST /users/{username}/authenticate`, `record-sign-in` and `change-password`. Its knowledge base says these serve a sign-in service, but the repository does not name its callers ([nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md)).
- `hmpps-audit-api` producers "are not named in this repository" ([hmpps-audit-api › Architecture](../hmpps-audit-api/architecture.md)). Three producers inside this system are identified on [Integration](integration.md#audit-queue).
- `token-verification-api` names only "whereabouts" (in the README smoke test) as a client ([token-verification-api › Architecture](../token-verification-api/architecture.md)).

## Why the boundary is drawn here

ADR 0002 (in both `hmpps-manage-users-api` and `nomis-user-roles-api`) split user management out of HMPPS Auth and `prison-api`:

- NOMIS user, role and password management moved into `nomis-user-roles-api`.
- Orchestration moved into `hmpps-manage-users-api`, so the UI does not need to know which system holds a user.

`hmpps-external-users-api` is part of a migration of external-user data out of `hmpps-auth`. Until that migration finishes it works directly on HMPPS Auth's database. HMPPS Auth itself is therefore outside this system, but it is tightly coupled to it. See [hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md) and [hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md).
