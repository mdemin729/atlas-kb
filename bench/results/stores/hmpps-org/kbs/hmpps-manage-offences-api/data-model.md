---
title: Data model
summary: PostgreSQL entities of manage-offences-api (offences, schedules, load tracking, NOMIS sync queues, risk actuarial codes), with Flyway migration layout.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/entity/Offence.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/entity/Schedule.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/entity/OffenceScheduleMapping.kt
  - src/main/resources/application.yml
  - src/main/resources/migration
---

# Data model

Storage is PostgreSQL; Flyway runs on startup from `classpath:/migration/postgres` and `classpath:/migration/common` (`application.yml`). Hibernate does not generate DDL. Integration tests use H2 per the README (only `migration/common` is shareable; `migration/postgres` holds Postgres-only scripts).

```mermaid
erDiagram
  OFFENCE ||--o{ OFFENCE_SCHEDULE_MAPPING : "is linked by"
  SCHEDULE_PART ||--o{ OFFENCE_SCHEDULE_MAPPING : "contains"
  SCHEDULE ||--o{ SCHEDULE_PART : "has"
  HOME_OFFICE_CODE ||--o{ OFFENCE : "category and subCategory"
  OFFENCE ||--o| OFFENCE : "parentOffenceId"
  OFFENCE ||--o{ OFFENCE_TO_SYNC_WITH_NOMIS : "queued by code"
  OFFENCE ||--o{ EVENT_TO_RAISE : "queued by code"
  RISK_ACTUARIAL_HO_CODE_CATEGORY ||--o{ RISK_ACTUARIAL_HO_CODE_FLAGS : "has"
  RISK_ACTUARIAL_HO_CODE ||--o{ RISK_ACTUARIAL_HO_CODE_FLAGS : "has"
```

## Entities (`src/main/kotlin/.../entity/`)

| Entity | Role |
|---|---|
| `Offence` | Offence from SDRS: `code`, `description`, `cjsTitle`, `startDate`, `endDate`, `category`/`subCategory` (Home Office), `legislation`, `parentOffenceId`, `sdrsCache`, max-period-of-indictment fields, `custodialIndicator`. Derived: `activeFlag` ("N" once end date has passed), `homeOfficeStatsCode` (`NNN/NN`), `parentCode` (first 7 chars of codes of 8+ chars) |
| `Schedule`, `SchedulePart`, `OffenceScheduleMapping` | Schedules, their parts and offence links |
| `HomeOfficeCode` | Category/sub-category with description (from S3 load) |
| `HoCodesLoadHistory`, `PreviousOffenceToHoCodeMapping`, `LegacySdrsHoCodeMapping` | HO code load tracking and comparison |
| `SdrsLoadResult`, `SdrsLoadResultHistory` | Per-SDRS-cache last load status, `nomisSyncRequired` |
| `NomisChangeHistory`, `NomisScheduleMapping`, `OffenceReactivatedInNomis` | NOMIS change audit and mappings |
| `OffenceToSyncWithNomis` | Queue: `HO_CODE_UPDATE`, `FUTURE_END_DATED` |
| `EventToRaise` | Outbox for domain events |
| `FeatureToggle` | Job switches (see `enum/Feature.kt`) |
| `RiskActuarialHoCode`, `RiskActuarialHoCodeCategory`, `RiskActuarialHoCodeFlags` | Offence-to-actuarial weighting mapping served by `/offences/actuarial-mapping` |

Table names are not set explicitly (`@Table` without a name), so they follow the Spring naming strategy; exact names are in the migrations.

## Migrations

- `migration/common/V1`..`V75`: schema plus many data migrations (schedule seeds, max-period fixes, encouragement offences, risk actuarial seeds). Do not edit applied versions.
- `migration/postgres/V69__create_dpr_user.sql`: creates a read user for Digital Prison Reporting using Flyway placeholders `dpr_user` and `dpr_password` (from `DPR_USER`/`DPR_PASSWORD`).
- `migration/postgres/V76__fix_encouragement_drift.sql`.
- `V8__shedlock.sql` creates the ShedLock table.
