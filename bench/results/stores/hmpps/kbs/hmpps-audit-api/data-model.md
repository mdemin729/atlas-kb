---
title: Data model
summary: Postgres schemas staff, prisoner and person_on_probation, the audit_event and user-identity tables, JPA entity mapping, indexes, and the Flyway migration layout for H2 vs PostgreSQL.
order: 70
sources:
  - src/main/resources/db/audit/V1_0__create_schemas.sql
  - src/main/resources/db/audit/V1_3__add_user_tables.sql
  - src/main/resources/db/audit/V1_4__create_pop_schema.sql
  - src/main/resources/db/audit/V1_6__subjectid_increase_staff_audit_table.sql
  - src/main/resources/db/audit_postgresql/V1_1__create_staff_audit_event_table.sql
  - src/main/resources/db/audit_postgresql/V1_7__add_audit_event_occurred_id_indexes.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/jpa/model/StaffAuditEvent.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/jpa/model/AuditUser.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsauditapi/jpa/model/AuthUserId.kt
  - src/main/resources/application.yml
---

# Data model

The service owns one PostgreSQL database, an RDS instance whose credentials come from secret `hmpps-audit-rds-secret`. The database has three schemas. Each schema has an identical `audit_event` table, and the user-identity tables live in `staff`. Hibernate never generates DDL (`ddl-auto: none`); Flyway owns the schema.

## Entity relationship diagram

```mermaid
erDiagram
  STAFF_AUDIT_EVENT {
    uuid id PK
    varchar what
    timestamptz occurred
    varchar who
    varchar operation_id
    varchar correlation_id
    varchar subject_id
    varchar subject_type
    varchar service
    json details
  }
  PRISONER_AUDIT_EVENT {
    uuid id PK
    varchar what
    timestamptz occurred
    varchar who
  }
  PERSON_ON_PROBATION_AUDIT_EVENT {
    uuid id PK
    varchar what
    timestamptz occurred
    varchar who
  }
  AUDIT_USER {
    uuid id PK
    timestamp creation_time
    timestamp last_modified_time
  }
  AUTH_USER_ID {
    serial id PK
    uuid audit_user_id FK
    varchar user_id
    boolean active
  }
  AUTH_EMAIL_ADDRESS {
    serial id PK
    uuid audit_user_id FK
    varchar email_address
    boolean active
  }
  AUTH_USERNAME {
    serial id PK
    uuid audit_user_id FK
    varchar username
    boolean active
  }
  AUTH_USER_UUID {
    serial id PK
    uuid audit_user_id FK
    uuid user_uuid
    boolean active
  }
  AUDIT_USER ||--o{ AUTH_USER_ID : "has"
  AUDIT_USER ||--o{ AUTH_EMAIL_ADDRESS : "has"
  AUDIT_USER ||--o{ AUTH_USERNAME : "has"
  AUDIT_USER ||--o{ AUTH_USER_UUID : "has"
```

The prisoner and person-on-probation tables have the same columns as the staff table; the diagram abbreviates them. The audit event tables have no relationship to the user tables.

## audit_event (all three schemas)

| Column | Type | Entity field | Notes |
|---|---|---|---|
| `id` | `uuid` PK | `id` | `@GeneratedValue`, or pre-set when S3 is enabled |
| `what` | `varchar(200)` not null | `what` | |
| `occurred` | `timestamptz` not null | `` `when` `` | Renamed because `when` is reserved |
| `who` | `varchar(80)` | `who` | |
| `operation_id`, `correlation_id` | `varchar(80)` | | |
| `subject_id`, `subject_type` | `varchar(200)` (widened from 80/100 in `V1_6`) | | Entity default `subjectType = "NOT_APPLICABLE"` |
| `service` | `varchar(200)` | | |
| `details` | `json` | `details: String` | Hikari `stringtype=unspecified` lets a string bind to `json` |

Entities: `StaffAuditEvent` (`staff.audit_event`), `PrisonerAuditEvent` (`prisoner.audit_event`) and `PersonOnProbationAuditEvent` (`person_on_probation.audit_event`). Each has a `toAuditEvent()` mapper to the shared `AuditEvent` model and a reverse `AuditEvent.toXxxAuditEvent()` in `listeners/model/AuditEvent.kt`.

Indexes per schema: `who`, `what`, `subject_id` and `service`, plus `(occurred, id)` from `V1_7`, which serves consolidation streaming. Every table, including the staff one, uses the `<schema>_…_idx` naming; the `service` index in each schema is named `<schema>_service`.

## User-identity tables (schema `staff`)

These tables come from `V1_3__add_user_tables.sql`. Each `audit_user` row is a stable audit-side identity, and the `auth_*` child tables hold the identifiers that hmpps-auth knows for that user. Per the entity's schema description, "in rare cases, a user may have more than one user_id".

| Table | Entity | Written by |
|---|---|---|
| `audit_user` | `AuditUser` (cascades to children) | `UserService` |
| `auth_user_id` | `AuthUserId` | `UserService` |
| `auth_email_address` | `AuthEmailAddress` | `UserService` |
| `auth_username` | `AuthUsername` | `UserService` |
| `auth_user_uuid` | none | Nothing; the table exists but has no entity or repository |

The tables have no unique constraints. `UserService.checkUserDoesNotExist` enforces uniqueness in application code before inserting. See [Event ingestion](components/ingestion.md#user-identity-ingestion).

## Repositories

| Repository | Notable methods |
|---|---|
| `StaffAuditRepository`, `PrisonerAuditRepository`, `PersonOnProbationAuditRepository` | `findPage(...)` JPQL with optional filters; `findAllByWhenGreaterThanEqualAndWhenLessThanOrderByWhenAscIdAsc` (stream, fetch size 1000); a `findAllByWhatAndCorrelationId…` finder for dev tests |
| `AuditUserRepository`, `AuthUserIdRepository`, `AuthEmailAddressRepository`, `AuthUsernameRepository` | `findAllByUserId`, `findAllByEmailAddress`, `findAllByUsername` |

## Flyway layout

`spring.flyway.locations: classpath:db/audit,db/audit_{vendor}` sets `schemas: staff,prisoner,person_on_probation` and `default-schema: staff`, so the Flyway history table lives in `staff`.

| Version | Folder | Change |
|---|---|---|
| `V1_0` | `audit` | Create schemas `staff`, `prisoner` |
| `V1_1` | `audit_h2` / `audit_postgresql` | `staff.audit_event` + indexes |
| `V1_2` | vendor | `prisoner.audit_event` + indexes |
| `V1_3` | `audit` | User-identity tables |
| `V1_4` | `audit` | Create schema `person_on_probation` |
| `V1_5` | vendor | `person_on_probation.audit_event` + indexes |
| `V1_6` | `audit` | Widen `subject_id` / `subject_type` to 200 |
| `V1_7` | vendor | `(occurred, id)` indexes (`create index concurrently` on Postgres) |

The `dev` profile uses H2 in PostgreSQL mode with `db/audit_h2`. The `postgres` profile points at a local Postgres with `db/audit_postgresql`. New migrations go under `src/main/resources/db/`; existing ones must not be edited (`AGENTS.md`).

## Outside Postgres

The S3/Athena archive keeps the same ten fields as strings in Parquet. Its schema and layout are described in [S3 and Athena archive](components/athena-archive.md).
