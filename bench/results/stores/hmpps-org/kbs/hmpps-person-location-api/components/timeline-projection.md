---
title: Timeline projection
summary: How external movements are deduplicated, normalised and projected into movement intervals, custodial episodes, prison stays and journeys, and merged into the database.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/DeduplicatedMovement.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/ProjectedTimeline.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/service/RefreshExternalMovementIntervals.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/service/RefreshAllIntervals.kt
  - src/main/resources/db/schema/V0_5__movement_interval.sql
---

# Timeline projection

The core business logic of the service. Given all `external_movement` rows (ARRIVAL / DEPARTURE) for one person, it computes four derived tables and reconciles them with what is stored.

## Pipeline

`RefreshExternalMovementIntervals.execute(RefreshPersonMovementIntervals)` (`service/RefreshExternalMovementIntervals.kt:37`), `@Transactional`:

1. Load all movements for the person, sorted by `occurredAt` then the legacy booking id and sequence parsed from `legacy_id` (`"<bookingId>_<sequence>"`, see `ExternalMovement.legacyIds`).
2. No movements: delete every projection row for the person and stop.
3. Work out the refresh window. `refreshFrom` is moved back to the last movement before it (`effectiveRefreshFrom`) so the preceding state is replayed. If there are no existing active/later episodes or stays, a **full rebuild** is forced (cutoff `null`).
4. `deduplicateAndPrioritize()` groups movements by `(occurredAt, movementType)`. Per group: highest-ordinal `journeyType` wins; origin/destination chosen by location priority Prison < Court < Hospital < SimpleLocation < null (lower number wins); differing reasons combine into a `HierarchicalReason`; the first non-null schedule reference is kept; legacy booking ids are unioned.
5. `normalizeForTimeline()` repairs sequences that do not strictly alternate ARRIVAL/DEPARTURE (typical of NOMIS data): consecutive arrivals at the same prison are merged; repeated RELEASE departures collapse unless an unlawfully-at-large (abscond/escape) release is followed by a normal one.
6. `projectIntervals(cutoff)` produces `TargetInterval`s: each movement starts an interval that ends at the next movement's time (open-ended for the last).
7. `projectTimeline()` is a small state machine producing `TargetEpisode`, `TargetStay` and `TargetJourney`:
   - ARRIVAL at a real prison opens an episode (unless the journey type is TEMPORARY_ABSENCE or COURT_APPEARANCE) and a stay; arrival elsewhere closes the open journey; a different prison transfers the stay out.
   - DEPARTURE with journey RELEASE closes stay (`RELEASED`), episode (`COMPLETED`, `DECEASED`, or kept open as `UNLAWFULLY_AT_LARGE` for abscond/escape) and journey. Merge-reason releases only count if they match the open stay's legacy booking, and are the last movement (`shouldProcessRelease`).
   - Other departures start a journey, mark the stay `IN_TRANSIT_EXTERNAL` (or `TRANSFERRED_OUT` for TRANSFER) and the episode `TEMPORARY_ABSENCE`.
   - Zero-length entries (start equals end) are removed.
8. `mergeEntities(...)` (`persistence/MergeEntities.kt`) diffs existing rows against targets for intervals, stays, episodes and journeys keyed by start time, deleting and saving as needed, so unchanged rows keep their ids and versions.

## Why this shape

- It is idempotent and order-insensitive: it always recomputes from movements, so late or repeated syncs converge on the same result.
- Partial refresh (`refreshFrom`) limits writes for the common case of appending a recent movement; `RefreshAllIntervals` (event `all.external-movement-intervals.refresh`) fans out one `RefreshPersonMovementIntervals` per person from `CustodialSeriesRepository.findPersonIdentifiers()` for a global rebuild.
- Schema constraints (`V0_5__movement_interval.sql`) back it up: generated `tsrange` columns and GiST exclusion constraints reject overlapping intervals, stays, episodes and journeys per person, all `deferrable initially deferred` so a merge can reshuffle rows inside one transaction.

## Status vocabularies

| Table | Values |
|---|---|
| `custodial_episode.status` | ACTIVE, TEMPORARY_ABSENCE, COMPLETED, UNLAWFULLY_AT_LARGE, DECEASED |
| `prison_stay.status` | RESIDENT, IN_TRANSIT_EXTERNAL, TRANSFERRED_OUT, RELEASED |
| `external_journey.type` | ADMISSION, COURT_APPEARANCE, TEMPORARY_ABSENCE, TRANSFER, RELEASE |
| `external_journey.status` | IN_TRANSIT, COMPLETED |

The read APIs (`RetrieveEpisodes`, `RetrieveTimeline`) expose episodes as "periods of custody" and stays as timeline stays; see [Interfaces](../interfaces.md).
