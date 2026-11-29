---
title: Data model
summary: Storage used by the repository - the prisoner-search OpenSearch document and the indexer's PostgreSQL tables (prisoner_hash, prisoner_differences) with Flyway migrations.
order: 70
sources:
  - common/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/common/model/Prisoner.kt
  - hmpps-prisoner-search-indexer/src/main/resources/db/migration/V1_1__prisoner_differences.sql
  - hmpps-prisoner-search-indexer/src/main/resources/db/migration/V1_0__prisoner_hash.sql
  - hmpps-prisoner-search-indexer/src/main/resources/db/migration/V1_2__prisoner_differences_add_column.sql
---

# Data model

## OpenSearch: `prisoner-search`

One document per prisoner, id = prisoner number (NOMS number). The class is `common/.../model/Prisoner.kt`; the mapping is generated from it by `PrisonerRepository.addMapping()`. The raw index listing in the README shows the index plus a one-document `prisoner-index-status` index (purpose not determined from the code reviewed).

Document sections by owner (derived from `removeDomainFields` in `PrisonerRepository.kt` and `PrisonerSynchroniserService`):

| Owner / source | Fields |
|---|---|
| NOMIS (prison-api) | Identity, aliases, location, booking, sentence dates, offences, physical attributes, addresses, phone/email, identifiers |
| incentives-api | `currentIncentive` |
| CSRA (prison-api or cell-sharing-risk-assessment-api) | `csra`, `currentCsra` |
| restricted-patients-api | `restrictedPatient`, `supportingPrisonId`, `dischargedHospitalId`, `dischargedHospitalDescription`, `dischargeDate`, `dischargeDetails`, and `locationDescription` for restricted patients |
| alerts-api | `alerts` (`PrisonerAlert`: code, type, active, expired) |
| complexity-of-need | `complexityOfNeedLevel` |

## PostgreSQL (indexer only)

```mermaid
erDiagram
  prisoner_differences {
    uuid prisoner_differences_id PK
    varchar noms_number
    varchar differences
    timestamp date_time
  }
```

`prisoner_differences` (`V1_1__prisoner_differences.sql`) stores a JSON-ish text of field differences per update, with indexes on `noms_number` and `date_time` (the index names in the migration are swapped relative to their columns). `V1_0__prisoner_hash.sql` and `V1_2__prisoner_differences_add_column.sql` exist; their contents were not reviewed, so the added column is not documented here. Rows are cleaned up by `PrisonerDifferencesService.deleteOldData()` at the start of each refresh batch and are queried via `GET /prisoner-differences`. Flyway runs from `spring.flyway.*` using the datasource credentials; the connection uses `sslmode=verify-full`.
