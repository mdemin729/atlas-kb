---
title: Data model
summary: Tables, relationships, Envers audit tables, migrations and the 7-year retention cleanup of the prison users database.
order: 30
sources:
  - src/main/resources/db/prison-users/V1_0__create_tables.sql
  - src/main/resources/db/prison-users/V1_3__add_sync_lock_table.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/jpa/User.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/prisonusersapi/service/UserCleanupService.kt
---

# Data model

```mermaid
erDiagram
  users ||--o{ user_emails : has
  users ||--o{ user_account : has
  user_account ||--o{ user_roles : has
  user_account ||--o{ user_accessible_caseloads : can_access
  user_account ||--o{ user_caseload_administrators : administers
  user_account ||--o{ user_caseload_members : member_of
  caseloads ||--o{ user_accessible_caseloads : ""
  caseloads ||--o{ user_caseload_administrators : ""
  caseloads ||--o{ user_caseload_members : ""
  users {
    uuid user_id PK
    uuid entra_uuid
    bigint legacy_staff_id UK
    text first_name
    text last_name
    varchar status
  }
  user_account {
    text username PK
    uuid user_id FK
    varchar account_type
    varchar account_status
    timestamp last_logged_in
    varchar active_caseload_id
  }
  caseloads {
    varchar caseload_id PK
    boolean active
    boolean administration_caseload
    boolean user_assignable
  }
  sync_lock {
    bigint legacy_staff_id PK
    timestamp locked_at
    varchar locked_by
  }
```

## Entities

- **`users`** (`jpa/User.kt`): a person. `user_id` is a generated UUID; `legacy_staff_id` is the unique NOMIS staff id used by sync, reconciliation and locking; `entra_uuid` (unique, nullable) is reserved for an Entra identity. `status` is `UserStatus` (ACTIVE, CAREER, INACT, MAT, PAT, SAB, SICK, SUS). Emails are not audited (`@NotAudited`).
- **`user_emails`**: unique `(user_id, email)`, one flagged `is_primary` (chosen by `PrimaryEmailDetector` during sync).
- **`user_account`**: keyed by `username` (a person can have a GENERAL and an ADMIN account — `UsageType`). `account_status` is `AccountStatus` (OPEN, EXPIRED, LOCKED, ... with NOMIS numeric codes). `active_caseload_id` points at a caseload.
- **`caseloads`**: reference data seeded by `V1_2__caseloads_data.sql`.
- **`user_roles`**, **`user_accessible_caseloads`**, **`user_caseload_administrators`** (active, expiry_date), **`user_caseload_members`** (start_date not null after `V1_6`, expiry_date, active): composite-key link tables, all `ON DELETE CASCADE` from `user_account` (and from `caseloads`).
- **`sync_lock`**: lock rows per `legacy_staff_id`; see [Sync and locking](components/sync-and-locking.md).
- **`shedlock`** table (`V1_5`) for scheduled-job locks.

## Audit

`V1_4__add_envers_audit_tables.sql` adds `revinfo` and `*_audit` tables (`users_audit`, `user_account_audit`, `user_emails_audit`, `user_roles_audit`, `user_accessible_caseloads_audit`, `user_caseload_administrators_audit`, `user_caseload_members_audit`), configured with suffix `_audit` and `store_data_at_delete: true` in `application.yml`. `AuditRevisionEntity` is the revision entity.

## Retention cleanup

`UserCleanupService.cleanup()` runs monthly (`0 0 0 1 * *`) under ShedLock name `UserCleanupService.cleanup`. It finds users whose latest audit row has `status = 'INACT'` and whose revision timestamp is older than 7 years, in batches (`user-cleanup.batch-size`, default 100), and in one transaction per batch deletes their audit rows, orphaned `revinfo` rows and then the live rows with raw SQL.

## Migrations

Flyway, locations `classpath:db/prison-users` (all DBs) plus `db/prison-users_postgresql` (`V1_1__add_indexes.sql`, Postgres only). Versions: V1_0 tables, V1_1 indexes, V1_2 caseload data, V1_3 sync_lock, V1_4 Envers, V1_5 shedlock, V1_6 member start date not null. How `prison-users_postgresql` is added to the Flyway locations for Postgres was not determined from the files read (`application-local-postgres.yml` is a likely place).
