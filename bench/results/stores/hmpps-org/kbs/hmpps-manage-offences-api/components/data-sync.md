---
title: Data synchronisation jobs
summary: How scheduled jobs load offences from SDRS, push them to NOMIS via prison-api, load Home Office codes from S3 and publish offence-changed events, plus the feature toggles that control them.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/SDRSService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/OffenceService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/HoCodeService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/EventService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/service/AwsS3Service.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/manageoffencesapi/enum/Feature.kt
---

# Data synchronisation jobs

Most of the service's behaviour is background work. All jobs use `@Scheduled` plus ShedLock (`@SchedulerLock`), run inside a transaction, and first check a feature toggle via `AdminService.isFeatureEnabled`. The scheduler configuration is excluded from the `test` profile (`config/SchedulerConfiguration.kt`).

## Job inventory

| Job | Schedule (cron) | Toggle | Source file |
|---|---|---|---|
| `fullSynchroniseWithSdrs` | `0 0 */1 * * *` (hourly) | `FULL_SYNC_SDRS` | `service/SDRSService.kt:68` |
| `deltaSynchroniseWithSdrs` | `0 */10 * * * *` | `DELTA_SYNC_SDRS`, and `FULL_SYNC_SDRS` must be off | `service/SDRSService.kt:103` |
| `nightlyDeltaSynchroniseWithSdrs` | `5 5 3 * * *` | `DELTA_SYNC_SDRS` | `service/SDRSService.kt:85` |
| `fullSyncWithNomis` | `0 0 */1 * * *` | `FULL_SYNC_NOMIS` | `service/OffenceService.kt:86` |
| `deltaSyncWithNomis` | `0 5-55/10 * * * *` | `DELTA_SYNC_NOMIS`, `FULL_SYNC_NOMIS` must be off | `service/OffenceService.kt:101` |
| `fullLoadOfHomeOfficeCodes` | `0 0 5,17 * * *` | `SYNC_HOME_OFFICE_CODES` | `service/HoCodeService.kt:37` |
| `publishEvents` | `0 5-55/10 * * * *` | `PUBLISH_EVENTS` | `service/EventService.kt:27` |
| cache eviction | every 2 hours; every 14 days for HO-code cache | none | `config/CacheConfiguration.kt:36` |

The toggle rows are seeded and altered by migrations (`V6__feature_toggle.sql`, `V9__feature_toggle_full_sync.sql`); current values are not determinable from the repository.

## SDRS load

`SDRSService` iterates `SdrsCache` entries (26 alphabetical offence caches, `GET_APPLICATIONS`, `GET_MOJ_OFFENCE`). For each it posts an `SDRSRequest` to the single SDRS endpoint via `SDRSApiClient`. A full load first snapshots `offence_schedule_mapping`, deletes offences, reloads every cache, then re-creates schedule mappings; a code comment warns this breaks for ENCOURAGEMENT ("E" suffix) offences and says prod only does delta loads. Per-cache results are saved in `sdrs_load_result` (with `nomisSyncRequired`) and `sdrs_load_result_history`. Offences with 8+ character codes get a parent offence (first 7 characters) in `setParentOffences`.

## NOMIS sync

`OffenceService.deltaSyncWithNomis` finds `sdrs_load_result` rows with `nomisSyncRequired = true`, pushes that cache's offences through `PrisonApiClient` (create/update offences, HO codes, statutes), clears the flag and writes history. `syncOtherOffencesWithNomis` handles rows in `offence_to_sync_with_nomis` with `NomisSyncType.HO_CODE_UPDATE` or `FUTURE_END_DATED` (offences whose end date has now passed), then deletes the processed rows. A full NOMIS sync is chunked per letter A to Z.

Manual NOMIS operations (`AdminController`) use `PrisonApiUserClient` so the caller's token is forwarded; schedule links use both clients (see [Schedules](schedules.md)).

## Home Office code load

`HoCodeService` reads parquet files from S3 bucket `mojap-manage-offences` using S3 Select (`AwsS3Service.loadParquetFileContents`). It selects the sub-directory with the greatest `extraction_timestamp=` value, skips files already recorded in `ho_codes_load_history`, keeps only rows with `mojap_latest_record = true`, saves `home_office_code` rows, then updates offence category/sub-category. Offences whose HO stats code changed are queued in `offence_to_sync_with_nomis` as `HO_CODE_UPDATE`. Previous mappings are stored in `previous_offence_to_ho_code_mapping` for comparison. Mappings are assumed never deleted.

## Event publishing

Changes queue `event_to_raise` rows. `EventService.publishEvents` publishes one SNS message per row to topic id `hmppseventtopic` with type `manage-offences.offence.changed`, `additionalInformation.offenceCode`, `occurredAt` in Europe/London, version 1. Failed rows are retained for the next run.

```mermaid
sequenceDiagram
  participant job as SDRSService
  participant sdrs as SDRS
  participant db as PostgreSQL
  participant nomis as OffenceService
  participant papi as prison-api
  participant ev as EventService
  participant sns as hmppseventtopic
  job->>sdrs: POST sdrsApi GetOffence per cache
  job->>db: save offences and sdrs_load_result nomisSyncRequired
  job->>db: insert event_to_raise
  nomis->>db: find caches needing NOMIS sync
  nomis->>papi: POST/PUT /api/offences/offence
  ev->>db: read event_to_raise
  ev->>sns: publish manage-offences.offence.changed
  ev->>db: delete published rows
```

The diagram's `event_to_raise` insertion on the SDRS path is inferred from `SDRSService` depending on `EventToRaiseRepository`; the exact insertion point was not traced.
