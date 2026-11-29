---
title: Event review aggregation
summary: How GET /event-review/prison/{prisonCode} calls Activities API then enriches events with prisoner details and prison names; the only multi-upstream path in the service.
order: 20
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/service/EventReviewService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/resource/EventReviewController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/dto/EventReviewDto.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/activitiesmanagementorchestratorapi/mapping/EventReviewSearchResultsMapping.kt
---

# Event review aggregation

## Purpose

"Event reviews" are events (e.g. cell moves, alert changes, incentive changes, merges, activity/appointment changes) that indicate a change of circumstances affecting a prisoner's activity allocations. They are stored and served by the Activities Management API. This service adds display data the UI needs.

## Endpoint

`GET /event-review/prison/{prisonCode}` (`EventReviewController.kt:27`), requires role `ACTIVITY_HUB` or `ACTIVITY_ADMIN`.

| Parameter | Default | Notes |
|---|---|---|
| `prisonCode` (path) | | blank rejected with 400 |
| `date` | required | `LocalDate` |
| `prisonerNumbers` | null | repeated query param |
| `filterAcknowledged` | null | true = acknowledged events, otherwise unacknowledged (as documented) |
| `filterEventTypes` | empty | forwarded upstream as `eventCodes` |
| `page` / `size` | 0 / 10 | |
| `sortDirection` | `ascending` | |

Response: `EventReviewSearchResultsDto` (`content`, `pageNumber`, `totalElements`, `totalPages`). Each `EventReviewDto` has event fields plus `prisonerDetails`, and type-specific `alertDetails`, `incentiveDetails`, `prisonerUpdatedDetails` (previous/new cell), `mergeDetails`.

## Flow

```mermaid
sequenceDiagram
  participant ui as Caller
  participant svc as EventReviewService
  participant act as Activities API
  participant ps as Prisoner Search API
  participant pr as Prison API
  ui->>svc: GET /event-review/prison/MDI?date=...
  svc->>act: GET /event-review/v2/prison/MDI
  act-->>svc: page of EventReview
  opt any event has a prisonerNumber
    svc->>ps: POST /prisoner-search/prisoner-numbers
    ps-->>svc: PrisonerBasicDetails list
  end
  opt activities-changed or appointments-changed events present
    svc->>pr: GET /api/agencies/MDI
    pr-->>svc: prison description
  end
  svc-->>ui: EventReviewSearchResultsDto
```

## Enrichment rules (`EventReviewService.kt:24`)

1. Fetch the page from Activities API and map to DTOs (`mapping/EventReviewSearchResultsMapping.kt`).
2. Collect distinct non-null `prisonerNumber`s; if any, look up `PrisonerBasicDetails` via `PrisonerSearchService.getBasicPrisonerDetailsMap` and set `prisonerDetails` on each event. Events with a missing/unknown number get `prisonerDetails = null`; a TODO in the code notes this case is unresolved.
3. If any event's `eventType` is `prison-offender-events.prisoner.activities-changed` or `prison-offender-events.prisoner.appointments-changed`, fetch the prison name from Prison API once and overwrite `eventData` of those events with it.
4. Paging metadata is passed through unchanged.

The `EventReviewDto` schema says the cell values of `prisonerUpdatedDetails` are "populated by the orchestrator", but the service code shown does not do this itself; whether it happens elsewhere is not determined from the repository (the `PrisonerUpdatedDetails` model only carries `previousCell`/`newCell` from upstream).

## Failure behaviour

Any upstream failure propagates (no partial results). A 404 from upstream becomes 404; other errors become 500 via `ActivitiesManagementOrchestratorApiExceptionHandler`. See [Upstream clients](upstream-clients.md).
