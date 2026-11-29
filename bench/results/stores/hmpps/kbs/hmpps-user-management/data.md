---
title: Data ownership
summary: Which part (or external system) owns each kind of user-management data - external users, NOMIS accounts, roles, email domains, allow list, bulk jobs, tokens, sessions, audit events - and how data is copied between them.
order: 50
sources:
  - hmpps-manage-users/architecture.md
  - hmpps-manage-users/interfaces.md
  - hmpps-manage-users-api/architecture.md
  - hmpps-manage-users-api/interfaces.md
  - hmpps-manage-users-api/data-model.md
  - hmpps-manage-users-api/glossary.md
  - hmpps-manage-users-api/components/upstream-adapters.md
  - hmpps-external-users-api/architecture.md
  - hmpps-external-users-api/data-model.md
  - nomis-user-roles-api/architecture.md
  - nomis-user-roles-api/data-model.md
  - token-verification-api/data-model.md
  - hmpps-audit-api/data-model.md
  - hmpps-audit-api/architecture.md
---

# Data ownership

Most user data in this system belongs to two external databases: HMPPS Auth's `auth-db` and the NOMIS Oracle database. Each has one API in this system that reads and writes it directly. The orchestration API and the UI keep almost nothing of their own. The two platform services (token verification and audit) own their own stores.

## Ownership map

| Data | System of record | Written by (in this system) | Read through | Evidence |
|---|---|---|---|---|
| External users (`source = 'auth'`), their groups, child groups, user roles, group assignable roles | `auth-db` (schema owned by HMPPS Auth) | `hmpps-external-users-api` | `hmpps-manage-users-api` `/externalusers`, `/groups` | [hmpps-external-users-api › Data model](../hmpps-external-users-api/data-model.md) |
| Role catalogue (all roles, admin types, hidden date) | `auth-db` `roles` | `hmpps-external-users-api` | `hmpps-manage-users-api` `/roles` | same |
| Email-domain allow list | `auth-db` `email_domain` | `hmpps-external-users-api` | `hmpps-manage-users-api` `/email-domains`, `GET /validate/email-domain` | same |
| NOMIS staff accounts, staff members, emails, caseloads, DPS and NOMIS role assignments, local admin authorities | NOMIS Oracle (`STAFF_USER_ACCOUNTS`, `STAFF_MEMBERS`, `INTERNET_ADDRESSES`, `USER_ACCESSIBLE_CASELOADS`, `USER_CASELOAD_ROLES`, `LOCAL_ADMIN_AUTHORITIES`, `LAA_*`) | `nomis-user-roles-api` | `hmpps-manage-users-api` `/prisonusers` | [nomis-user-roles-api › Data model](../nomis-user-roles-api/data-model.md) |
| NOMIS role catalogue (`OMS_ROLES`) | NOMIS Oracle | `nomis-user-roles-api` | `hmpps-manage-users-api` `POST/PUT /roles` | same |
| NOMIS account status and password hash | Oracle dictionary (`DBA_USERS`, `SYS.USER$`) via `oms_utils` | `nomis-user-roles-api` | — | [nomis-user-roles-api › NOMIS database access](../nomis-user-roles-api/components/nomis-database-access.md) |
| Environment allow list | HMPPS Auth (`/api/user/allowlist`) | HMPPS Auth, on behalf of `hmpps-manage-users-api` | `hmpps-manage-users-api` `/users/allowlist` | [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md) |
| Azure AD users, user UUIDs, auth emails | HMPPS Auth | HMPPS Auth | `hmpps-manage-users-api` adapters | [hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md) |
| Delius (probation) users | Delius via `hmpps-auth-and-delius` | none (read-only) | `hmpps-manage-users-api` cross-source lookup | same |
| Bulk role jobs and items | `hmpps-manage-users-api` Postgres (`bulk_user_job`, `bulk_user_job_item`) | `hmpps-manage-users-api` | `/bulk-jobs/user-role-additions` | [hmpps-manage-users-api › Data model](../hmpps-manage-users-api/data-model.md) |
| Issued token ids (`jti`, `authJwtId`, `subject`) | `token-verification-api` Redis (`tva-elasticache-redis`), 24-hour TTL | HMPPS Auth via `POST /token`; revoked by HMPPS Auth and `DELETE /token/self` | `POST /token/verify` | [token-verification-api › Data model](../token-verification-api/data-model.md) |
| UI sessions and the `RedisTokenStore` | `hmpps-manage-users` Redis (`hmpps-redis`) | `hmpps-manage-users` | — | [hmpps-manage-users › Interfaces](../hmpps-manage-users/interfaces.md) |
| Audit events (staff, prisoner, person on probation) and user-identity tables | `hmpps-audit-api` Postgres (`staff.audit_event`, `prisoner.audit_event`, `person_on_probation.audit_event`, `staff.audit_user`, …), optionally S3 Parquet | `hmpps-audit-api` listeners | `/audit/**` search APIs | [hmpps-audit-api › Data model](../hmpps-audit-api/data-model.md) |

The `auth-db` `users` table also holds rows for other sources (`nomis`, `delius`, `azuread`). `hmpps-external-users-api` restricts itself to `source = 'auth'` ([hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md)). The `hmpps-manage-users-api` glossary describes HMPPS Auth as holding "a copy of every user who has logged in" ([hmpps-manage-users-api › Glossary](../hmpps-manage-users-api/glossary.md)).

## How data propagates

### Roles live in two places

A role whose admin types include `DPS_ADM` or `DPS_LSA` must exist both in the `auth-db` role catalogue and in NOMIS `OMS_ROLES`. `hmpps-manage-users-api` `RolesService` writes both on create and update. Some details differ between the two stores:

- The NOMIS name is cut to 30 characters.
- `adminRoleOnly` is set from `DPS_LSA`.
- `DPS_ADM` is added when `DPS_LSA` is present.

The two writes are not in one transaction, so the stores can drift apart ([hmpps-manage-users-api › Flows](../hmpps-manage-users-api/flows.md), [hmpps-manage-users-api › Upstream adapters](../hmpps-manage-users-api/components/upstream-adapters.md)).

In NOMIS, DPS roles are `APP`-type roles held against the pseudo-caseload `NWEB` ([nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md)). Bulk jobs and the role endpoints of `hmpps-manage-users-api` both pass `caseloadId=NWEB`.

### Prison-user email: NOMIS and HMPPS Auth

Prison users have an email in NOMIS and may also have one in HMPPS Auth. When an administrator opens a DPS user, the UI calls `POST /prisonusers/{username}/email/sync`. That call copies the NOMIS email into HMPPS Auth ([hmpps-manage-users › Flows](../hmpps-manage-users/flows.md), [hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md)). Elsewhere, `GET /users/{username}/email` reads HMPPS Auth first and falls back to the source system.

### External users: auth-db shared with HMPPS Auth

`hmpps-external-users-api` and HMPPS Auth write the same `auth-db` tables. The schema belongs to HMPPS Auth, and Flyway is disabled in deployed environments. An optional flag, `hmpps-auth.sync-user` (default `false`), makes `hmpps-manage-users-api` also push external-user email, enabled-state and creation changes to HMPPS Auth `/api/externaluser/sync/*` ([hmpps-manage-users-api › Interfaces](../hmpps-manage-users-api/interfaces.md)). The sources do not say why both paths exist.

### Audit events

Audit records are copies of events produced elsewhere. They are never written back to a source system. The UI, `hmpps-manage-users-api` and `hmpps-external-users-api` publish to the SQS audit queue, and `hmpps-audit-api` stores the events (see [Integration › Audit queue](integration.md#audit-queue)). `nomis-user-roles-api` keeps no audit table and sends no audit messages: its `NURA-*` Application Insights events are its only audit trail.

## Data each part does not keep

| Part | Has no store for | Evidence |
|---|---|---|
| `hmpps-manage-users` | Any user data (Redis holds sessions and tokens only) | [hmpps-manage-users › Architecture](../hmpps-manage-users/architecture.md) |
| `hmpps-manage-users-api` | Anything other than bulk-job state | [hmpps-manage-users-api › Architecture](../hmpps-manage-users-api/architecture.md) |
| `hmpps-external-users-api` | A schema of its own in production | [hmpps-external-users-api › Architecture](../hmpps-external-users-api/architecture.md) |
| `nomis-user-roles-api` | A schema of its own (H2 is used only for dev and tests) | [nomis-user-roles-api › Architecture](../nomis-user-roles-api/architecture.md) |
