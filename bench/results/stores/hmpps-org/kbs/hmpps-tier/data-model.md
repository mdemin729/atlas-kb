---
title: Data model
summary: PostgreSQL tables tier_calculation (JSONB history) and tier_summary (latest per CRN), their columns, indexes and Flyway migration history.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/jpa/entity/TierCalculationEntity.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppstier/jpa/entity/TierSummaryEntity.kt
  - src/main/resources/db/migration/all/V2_0__RECREATE_TIER_CALCULATION.sql
  - src/main/resources/db/migration/all/V3_0__CREATE_TIER_SUMMARY.sql
---

# Data model

```mermaid
erDiagram
    tier_calculation {
        bigint id PK
        uuid uuid
        varchar crn
        timestamp created
        jsonb data
        varchar change_reason
    }
    tier_summary {
        varchar crn PK
        uuid uuid
        varchar tier
        boolean provisional
        varchar protect_level
        smallint change_level
        boolean unsupervised
        integer version
        timestamp last_modified
    }
    tier_summary }o--|| tier_calculation : "uuid of latest"
```

The relation is logical only; no foreign key is declared in the migrations I read.

## `tier_calculation`

Append-only history, one row per calculation (`TierCalculationEntity`). `data` is JSONB mapped through `TierCalculationResultEntity` (Hypersistence `JsonType`): `tier`, `provisional`, `protect`, `change`, `calculationVersion` ("2" or "3"), `deliusInputs`, `oasysInputs`, `assessmentSummary`. Indexes: `(crn, created)` and `(crn, uuid)`. Rows from before V3 have no `tier`; `TierV3Reader.dtoV2` renders them as protect+change strings in history.

## `tier_summary`

One row per CRN (`TierSummaryEntity`), optimistic-locked with `@Version`, `last_modified` audited. Used for latest-tier lookups, batch lookups and `tier-counts`. Columns `tier`, `provisional`, `unsupervised` were added by V4, V6, V9 (names inferred from migration file names and the entity).

## Migrations

Flyway locations: `classpath:db/migration/postgres` and `classpath:db/migration/all` (only `all` exists in the repository). V1–V2 create the table; V3 summary; V4 unsupervised; V5 change reason; V6 tier column; V8 NA tier; V9 provisional flag; V10 add missing tier; V7/V11/V12 add, update and drop an `ogrs4_rescored_assessment` table (dropped).

Helper scripts in `scripts/` (`generate-ogrs4-rescore-sql.py`, `remove-v3-tiers.py`) are one-off operational tools; their usage is not documented in the repository.
