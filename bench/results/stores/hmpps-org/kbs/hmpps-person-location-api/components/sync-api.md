---
title: Sync, resync and reconciliation API
summary: How NOMIS data is pushed into the service via /sync, bulk /resync and /reconciliation endpoints, including id mapping, conflicts and audit handling.
order: 50
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/SyncController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/ResyncController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/ReconciliationController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/internal/ExternalMovementSync.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/internal/CustodialSeriesSync.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/internal/ExternalMovementsResync.kt
---

# Sync, resync and reconciliation API

All three controllers require `ROLE_PERSON_LOCATION__SYNC__RW` and exist to keep this service in step with NOMIS during and after migration of movement data. Endpoint list: [Interfaces](../interfaces.md).

## Identity mapping

Each record has a DPS UUID (`dpsId`, UUIDv7 via `uuidv7()` default / `IdGenerator`) and a legacy id: `legacyId` (booking id, `bigint`) for `custodial_series`, and `legacyId` (`"<bookingId>_<sequence>"` text) for `external_movement`. Sync looks up by `dpsId` first and falls back to `legacyId`, so NOMIS-originated records can be created without knowing a DPS id. Responses return `ReferenceId(id)` so the caller can store the mapping; resync returns `ResyncResponse` with `dpsId`/`legacyBookingId`/`legacySequenceNumber` mappings.

## Single-record sync

- `CustodialSeriesSync.sync` upserts a series. Delete is refused with `ConflictException` while movements exist.
- `ExternalMovementSync.sync` requires `dpsCustodySeriesId`, rejects a person identifier different from the series' with `ConflictException` ("Person identifier mismatch"), upserts the movement, then publishes `RefreshPersonMovementIntervals(personIdentifier, min(oldOccurredAt, newOccurredAt))` so projections are rebuilt from the earliest affected time. Delete uses the previous movement's time as refresh point.
- The request carries `syncUser` (`username`, `activeCaseloadId`) and `occurredAt`; these populate the `RequestContext` (source `NOMIS`) used by Envers auditing (`audit_revision.username`, `caseload_id`).

## Bulk resync

`PUT /resync/external-movements/{personIdentifier}` (`ExternalMovementsResync.all`) takes the full set of series and movements for a person and makes the DB match:

- context is `migratingData = true`, so any outbox domain events are created already marked published (`EntityInterceptor`);
- existing rows are matched by DPS id, legacy id, or related movement ids; anything stored but absent from the request is deleted (`removeNotInResync`);
- original NOMIS created/modified timestamps and users are stored in `MigrationSystemAudit` (`sync/internal/MigrationSystemAudit.kt`);
- a single `RefreshPersonMovementIntervals(personIdentifier)` (full rebuild) is published.

## Reconciliation

`GET /reconciliation/external-movements/{personIdentifier}` returns `ReconciliationResponse`: the series with movements and a `ReconciliationPrisonerStatus` (`inCustody`, `prisonCode`, `temporarilyAbsent`, `transferring`) plus derived `expectedLegacyInOut` (`TRN`, `IN`, `OUT`) and `expectedLegacyActive` (`ACTIVE`/`INACTIVE`) so a caller can compare against NOMIS.
