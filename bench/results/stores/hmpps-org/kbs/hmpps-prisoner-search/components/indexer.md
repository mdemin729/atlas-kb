---
title: Indexer (hmpps-prisoner-search-indexer)
summary: How the indexer consumes NOMIS and domain events, enriches and upserts Prisoner documents in OpenSearch, publishes domain events, records diffs and runs batch refresh jobs.
order: 30
sources:
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/listeners/DomainEventListener.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/listeners/OffenderEventListener.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/services/PrisonerSynchroniserService.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/repository/PrisonerRepository.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/batch/BatchManager.kt
  - hmpps-prisoner-search-indexer/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/indexer/services/events/HmppsDomainEventEmitter.kt
---

# Indexer (`hmpps-prisoner-search-indexer`)

Base package: `uk.gov.justice.digital.hmpps.prisonersearch.indexer`. Entry point `HmppsPrisonerSearchIndexer.kt`.

## Responsibilities

1. Keep the `prisoner-search` OpenSearch index current from NOMIS offender events and HMPPS domain events.
2. Publish `prisoner-offender-search.prisoner.*` domain events when documents change.
3. Store field-level differences in PostgreSQL (`prisoner_differences`).
4. Run scheduled batch jobs (index size comparison, full and active refresh).
5. Provide admin endpoints for maintenance and manual event recovery.

## Internal structure

| Package | Purpose |
|---|---|
| `listeners/` | `@SqsListener` classes: `OffenderEventListener` (queue `offenderqueue`), `DomainEventListener` (`hmppsdomainqueue`), `PopulateIndexListener` (`index`) |
| `services/IndexListenerService.kt` | Maps each event type to a sync action |
| `services/PrisonerSynchroniserService.kt` | Core logic: translate NOMIS booking + domain data into a `Prisoner`, update the index, trigger diffs/events |
| `repository/PrisonerRepository.kt` | OpenSearch access via Spring Data OpenSearch + low-level client |
| `services/*Service.kt` (Nomis, Alerts, Incentives, Csra, ComplexityOfNeed, RestrictedPatient, PrisonRegister) | WebClient wrappers for upstream APIs |
| `services/events/` | `HmppsDomainEventEmitter` and event services that decide which events to raise (alerts, convicted status, movements) |
| `batch/BatchManager.kt` | Cronjob entry: runs one `BatchType` then closes the Spring context |
| `resource/` | Admin REST controllers |
| `model/translator.kt`, `model/nomis/` | NOMIS booking DTOs and translation to `common.model.Prisoner` |
| `org/openapitools/client/infrastructure` and generated packages | Generated API client plumbing (see build) |

## Event handling

`OffenderEventListener` routes NOMIS event names into groups: movement events and booking events call `externalMovement` / `offenderBookingChange` (sync by booking id); the long `offenderEvent` set calls `offenderChange` (sync by prisoner number); `OFFENDER-DELETED` calls `maybeDeleteOffender` (only deletes if the offender no longer exists in NOMIS, because it may be an alias deletion); `BOOKING_NUMBER-CHANGED` handles merges; `ASSESSMENT-INSERTED/UPDATED/DELETED` are republished to the queue with a delay (`republish.delayInSeconds`) under a `_REPUBLISH` suffix type before processing. Unknown types are logged and ignored.

`DomainEventListener` handles incentives, CSRA (only when `csra.from-csra-api`), restricted patients, `person.alerts.changed` and `complexity-of-need.level.changed`; each triggers a targeted `reindex*` that updates only that slice of the document.

Failures: `OffenderEventQueueService.handleLockingFailureOrThrow` handles optimistic-locking conflicts by requeueing; other errors propagate so SQS moves the message to the DLQ. A cronjob transfers DLQ messages back every 10 minutes (`PrisonerUpdates.md`).

## Document update strategy

- **Create**: when no document exists, `PrisonerSynchroniserService` fetches every domain source (incentive, restricted patient, alerts, complexity of need, optionally CSRA) in `runCatching`, creates the document, emits `prisoner.created`, plus movement/convicted-status events.
- **Update from NOMIS**: only NOMIS-owned fields are written; `removeDomainFields` drops fields owned by other sources. If OpenSearch reports `UPDATED`, a diff event (`prisoner.updated`) is generated with `categoriesChanged`; `NOOP` is logged as `PRISONER_OPENSEARCH_NO_CHANGE` telemetry. If the booking id changed, incentive and restricted-patient data are re-fetched.
- **Complexity of need** is only fetched for female prisons (via `PrisonRegisterService`) or restricted patients; if the prison register is unavailable it fetches regardless.
- **Restricted patients** are detected by `assignedLivingUnit.agencyId == "OUT"`.
- **Event emission failures** are logged and tracked (`EVENTS_SEND_FAILURE`) but not retried, because the index is already updated; events must then be raised manually via `PUT /events/prisoner/...`.
- Events are sent to the `publish` queue with `publish.delayInSeconds` (5s) delay and event type prefixed by `diff.prefix`. `diff.host` supplies the `detailUrl` base.

## Batch jobs

`BatchManager` is active only if `batch.enabled=true` and reads `batch.type`. Helm `batchjobs` define cronjobs (prod: compare every 10 minutes, full refresh Mon/Thu 20:00, active refresh the other nights 21:05). Refresh flow: `RefreshIndexService.startFullIndexRefresh` refuses if the index queue is non-empty (`ActiveMessagesExistException`), then sends a `REFRESH_INDEX` message; the listener splits NOMIS ID ranges (`index-build.page-size` 1000) into `REFRESH_PRISONER_PAGE` messages, then per-prisoner `REFRESH_PRISONER` messages that call `refreshAndReportDiffs`. Old diff rows are deleted first (`prisonerDifferencesService.deleteOldData()`).

## Operational docs in the repo

`hmpps-prisoner-search-indexer/` contains `IndexMaintenance.md`, `PrisonerDifferences.md`, `Alerts.md`, `AddingNewField.md`, `GeneratingApiClient.md`, `RestoringSnapshots.md`, `OpenSearchAccess.md` and `RegressionTests.md`; consult them for runbooks (not reviewed in detail here). The README also links `Running.md`, `SendingMessages.md` and `UsefulQueries.md`, which were not found in the file listing.
