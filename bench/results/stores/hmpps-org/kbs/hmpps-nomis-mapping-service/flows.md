---
title: Runtime flows
summary: Sequence diagrams for the main runtime scenarios - create and look up a mapping, migration replace of a prisoner's mappings, public bulk lookup, and the scheduled visit-balance cleanup.
order: 60
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertsMappingResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/alerts/AlertMappingService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/config/NomisMappingServiceExceptionHandler.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/api/PublicApiResource.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/nomismappingservice/timed/ClearVisitBalanceAdjustmentEntries.kt
---

# Runtime flows

## Create a mapping, with duplicate handling

A synchronisation client creates the DPS entity (or receives a NOMIS entity), then records the pairing. The `POST` is not idempotent: a repeat is a 409 that returns both bodies so the client can decide.

```mermaid
sequenceDiagram
  participant client as Sync client
  participant res as MappingResource
  participant svc as MappingService
  participant db as PostgreSQL
  client->>res: POST /mapping/alerts (JWT)
  res->>res: verify role NOMIS_MAPPING_API__SYNCHRONISATION__RW
  res->>svc: createMapping(dto)
  svc->>db: INSERT alert_mapping
  alt unique key violated
    db-->>res: DuplicateKeyException
    res-->>client: 409 errorCode 1409 with duplicate and existing
  else ok
    res-->>client: 201 Created
  end
```

The resource catches `DuplicateKeyException` and raises `DuplicateMappingException`, which `NomisMappingServiceExceptionHandler` renders as `DuplicateMappingErrorResponse` (imports in `AlertsMappingResource.kt:9,26-27`).

## Replace all of a prisoner's mappings (migration or merge)

For per-prisoner domains such as alerts, the migration tool sends the complete set for an offender. The service deletes the old rows and inserts the new in one transaction (`AlertMappingService.createMappings` / `replaceMappings`); for a merge it also deletes the removed offender's rows (`replaceMappingsAfterMerge`). `label` and `mappingType` are stamped on every row, and `alert_prisoner_mapping` gets a summary row.

```mermaid
sequenceDiagram
  participant mig as Migration tool
  participant res as MappingResource
  participant svc as AlertMappingService
  participant db as PostgreSQL
  mig->>res: PUT per-prisoner mappings (offenderNo, mappings, label)
  res->>svc: replaceMappings
  svc->>db: DELETE alert_mapping by offender_no
  svc->>db: INSERT all new rows
  svc->>db: INSERT alert_prisoner_mapping
  res-->>mig: 2xx
  mig->>res: GET migration listing by migration id
  res->>svc: getByMigrationId(page, label)
  svc->>db: SELECT page and COUNT concurrently
  res-->>mig: Page of mappings
```

The exact HTTP verbs/paths for these per-prisoner calls were not read; see `AlertsMappingResource.kt`.

## Public lookup of locations and sentences

```mermaid
sequenceDiagram
  participant dps as DPS service
  participant api as PublicApiResource
  participant svc as LocationMappingService
  participant db as PostgreSQL
  dps->>api: POST /api/locations/nomis with list of ids
  api->>api: role LOCATIONS__R or SYNCHRONISATION__RW
  api->>svc: getAllMappingsByNomisIds
  svc->>db: SELECT location_mapping
  api-->>dps: list of nomisLocationId and dpsLocationId
```

Single lookups return 404 when no mapping exists; bulk lookups return only those found.

## Scheduled cleanup of visit balance adjustment mappings

`ClearVisitBalanceAdjustmentEntries.removeOldVisitBalanceAdjustment` runs on `visit-balance-adjustment.expiry.schedule.cron` (02:00 daily by default), takes a ShedLock named "Clear expired visit adjustment mappings" (min 1 minute, max 5 minutes) so only one replica runs it, deletes rows older than `expiryDays` (28) and tracks a telemetry event. Exceptions are caught and logged so the schedule keeps running.
