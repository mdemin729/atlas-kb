---
title: Data model
summary: The single confirmed_arrival PostgreSQL table, its Flyway migrations and how the DPR report reads it.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/model/confirmedarrivals/ConfirmedArrival.kt
  - src/main/resources/db/migration/common
  - src/main/resources/reports/arrivals-report.json
---

# Data model

The service owns one table, `confirmed_arrival`, mapped by the JPA entity `ConfirmedArrival` (`ddl-auto: none`; schema is managed only by Flyway).

```mermaid
erDiagram
  confirmed_arrival {
    serial id PK
    varchar prison_number
    varchar arrival_id "nullable, BASM move id"
    timestamp timestamp
    varchar prison_id
    bigint booking_id
    date arrival_date
    varchar arrival_type
    varchar username "nullable"
  }
```

`arrival_type` values (`ConfirmedArrivalType`): `NEW_TO_PRISON`, `NEW_BOOKING_EXISTING_OFFENDER`, `RECALL`, `COURT_TRANSFER`, `TEMPORARY_ABSENCE`, `TRANSFER`.

## Migrations

Flyway locations: `classpath:/db/migration/postgres` and `classpath:/db/migration/common` (only `common` exists in the repo).

| Version | Change |
|---|---|
| V1_1 | Create table, indexes on id, arrival_date, prison_number |
| V1_2 | `booking_id` to bigint |
| V1_3 | add `username` |
| V1_4 | `movement_id` nullable (unexpected arrivals have no BASM move) |
| V1_5 | rename `movement_id` to `arrival_id` |

## Usage

- `ArrivalsService` filters BASM arrivals using `findAllByArrivalDateAndPrisonId`, and builds `/events` CSV from `findAllByArrivalDateIsBetween`.
- The DPR report `transactions/arrivals` (`arrivals-report.json`) selects `prison_id`, `timestamp`, `arrival_type`, `username` from the table, with an access policy requiring role `PRISONS_REPORTING_USER` and a row-level policy `prison_id IN (caseloads)`.
- Tests use H2 (`h2flyway` profile group).
