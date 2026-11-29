---
title: Data model
summary: PostgreSQL tables for custodial series, movements and their derived projections, plus the outbox and Envers audit tables, with Flyway migration history.
order: 60
sources:
  - src/main/resources/db/schema/V0_1__initial_schema.sql
  - src/main/resources/db/schema/V0_5__movement_interval.sql
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/entities/ExternalMovement.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/entities/CustodialSeries.kt
  - src/main/resources/application.yml
---

# Data model

PostgreSQL, managed by Flyway (`classpath:db/schema`, `ddl-auto: validate`). Primary keys are UUIDs generated with `uuidv7()` (requires a recent PostgreSQL). `person_identifier` is `varchar(7)` (a NOMS number). Optimistic locking via a `version` column on every entity.

## Source-of-truth vs derived tables

```mermaid
erDiagram
  custodial_series ||--o{ external_movement : "series_id"
  custodial_series {
    uuid id
    varchar person_identifier
    enum status
    boolean is_active
    timestamp opened_at
    bigint legacy_id
  }
  external_movement {
    uuid id
    varchar person_identifier
    enum movement_type
    enum journey_type
    jsonb reason
    timestamp occurred_at
    jsonb origin
    jsonb destination
    text legacy_id
  }
  movement_interval {
    uuid id
    varchar person_identifier
    timestamp valid_from
    timestamp valid_to
    tsrange period
  }
  custodial_episode {
    uuid id
    varchar person_identifier
    enum status
    timestamp commenced_at
    timestamp concluded_at
  }
  prison_stay {
    uuid id
    varchar person_identifier
    varchar prison_code
    enum status
    timestamp arrived_at
    timestamp departed_at
  }
  external_journey {
    uuid id
    varchar person_identifier
    enum type
    enum status
    timestamp commenced_at
  }
  hmpps_domain_event {
    uuid id
    uuid entity_id
    text event_type
    jsonb event
    boolean published
  }
```

- **Written by sync:** `custodial_series` (one per NOMIS booking; `uq_custodial_series_legacy_id`) and `external_movement` (ARRIVAL/DEPARTURE; `reason`, `origin`, `destination` are JSON `MovementReason`/`Location` values; `schedule_reference` converted by `ExternalReferenceConverter`).
- **Derived by [Timeline projection](components/timeline-projection.md):** `movement_interval`, `custodial_episode`, `prison_stay`, `external_journey`. After `V0_5` these hold only `person_identifier` (no foreign keys to series/episode) and are protected by per-person GiST exclusion constraints on a generated `period` range.
- **Outbox:** `hmpps_domain_event` with partial index on unpublished rows.
- **Audit:** `audit_revision` (source `DPS`/`NOMIS`, username, caseload_id, reason, `affected_entities`) and `<table>_audit` tables (Envers suffix `_audit`, `rev_id`, `rev_type`). `V0_6__drop_audit_for_projections.sql` removes auditing of projection tables. `MigrationSystemAudit` keeps original NOMIS create/modify info (table defined in a migration not individually reviewed here).

## Migration history

| File | Purpose (from names/content) |
|---|---|
| `V0_1__initial_schema.sql` | Enums, series, episode, stay, journey, movement, outbox, audit tables |
| `V0_2__resync_movements.sql` | Resync support (not individually reviewed) |
| `V0_3__remove_external_reference_unique_constraint.sql` | Drops unique constraint on external reference |
| `V0_4__disconnect_series_episode.sql` | Detaches episode from series |
| `V0_5__movement_interval.sql` | Recreates projection tables with ranges; adds `movement_interval`; enables `btree_gist` |
| `V0_6__drop_audit_for_projections.sql` | Stops auditing projections |
| `V0_7` / `V0_8` | Add and then enforce `reason` on `movement_interval` |

Connection: `jdbc:postgresql://${db.server}/${db.name}`, Hikari max pool 30, `sslmode=verify-full`, `reWriteBatchedInserts=true`, Hibernate batch size 1000.
