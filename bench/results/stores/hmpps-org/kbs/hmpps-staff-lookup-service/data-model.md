---
title: Data model
summary: PostgreSQL tables staff, staff_temp and build_status, trigram index, Flyway migrations and the rename-based table swap.
order: 40
sources:
  - src/main/resources/db/migration/V1_0__ADD_STAFF_TABLES.sql
  - src/main/resources/db/migration/V1_1__ADD_INDEXES.sql
  - src/main/resources/db/migration/V1_2__ADD_BUILD_STATUS_TABLE.sql
  - src/main/resources/swap-staff-tables.sql
---

# Data model

```mermaid
erDiagram
  staff {
    serial id PK
    varchar first_name
    varchar last_name
    varchar job_title
    varchar email
  }
  staff_temp {
    serial id PK
    varchar first_name
    varchar last_name
    varchar job_title
    varchar email
  }
  build_status {
    serial id PK
    timestamp last_failed_build_date_time
    timestamp last_successful_build_date_time
  }
```

- `staff` is what searches read; `staff_temp` (created `LIKE staff INCLUDING ALL`) is where the indexer writes. They are structurally identical and have no relation.
- `build_status` holds a single row (id 1, inserted by the migration) used by `IndexingStatusService`.
- `email` has a GIN `gin_trgm_ops` index on both tables (`V1_1__ADD_INDEXES.sql`, built `CONCURRENTLY`; requires the `pg_trgm` extension created in `V1_0`).
- `last_name` NOT NULL was dropped in `V1_3__DROP_NON_NULL_LAST_NAME_CONSTRAINT.sql`.
- Staff rows come from Graph: `email` is `mail` falling back to `userPrincipalName`, lower-cased; `first_name` is `givenName` falling back to `displayName`; only emails ending with `email.domain` (`@justice.gov.uk`) are kept.

## Table swap

`swap-staff-tables.sql` in one transaction renames `staff`→`staff_old`, `staff_temp`→`staff`, `staff_old`→`staff_temp`, then `TRUNCATE staff_temp RESTART IDENTITY`. Because the indexes travel with the tables, the freshly built `staff` is already indexed.

Migrations run through Flyway over JDBC at startup (`spring.flyway` in `application.yml`, `transactional-lock: false`, needed for `CREATE INDEX CONCURRENTLY`).
