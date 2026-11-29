---
title: Runtime flows
summary: Sequence diagrams for listing expected arrivals, confirming an arrival, and recording a body scan.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/model/arrivals/ArrivalsService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/model/arrivals/ConfirmationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/welcometoprison/model/confirmedarrivals/ArrivalListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/bodyscan/model/CreateBodyScanService.kt
---

# Runtime flows

## Listing expected arrivals

`ArrivalsService.getArrivals` takes moves into the prison from BASM, drops those already in `confirmed_arrival` for that day and prison, then asks prisoner-search for potential matches per arrival. `isCurrentPrisoner` is true only if matches exist and all are current prisoners.

```mermaid
sequenceDiagram
  participant ui as welcome-people-into-prison-ui
  participant api as ArrivalsResource/ArrivalsService
  participant basm as BASM API
  participant db as confirmed_arrival
  participant ps as prisoner-search
  ui->>api: GET /prisons/{prisonId}/arrivals
  api->>basm: lookup location, then moves to that location
  api->>db: findAllByArrivalDateAndPrisonId
  loop each unconfirmed arrival
    api->>ps: POST /prisoner-search/possible-matches
  end
  api-->>ui: arrivals with potentialMatches
```

## Confirming an arrival

`ConfirmationService.confirmArrival`:
- new-to-prison → `prison-api POST /api/offenders` (create and admit), type `NEW_TO_PRISON`;
- otherwise look up the prisoner in prisoner-search; a current prisoner raises `ConflictException`;
- movement reason in `RECALL_MOVEMENT_REASON_CODES` → recall (`PUT /api/offenders/{no}/recall`), type `RECALL`; else new booking (`POST /api/offenders/{no}/booking`), type `NEW_BOOKING_EXISTING_OFFENDER`.

Court returns require the prisoner to be current (else conflict) and call `court-transfer-in`; transfers and temporary absences use `transfer-in` and `temporary-absence-arrival` with types `TRANSFER` and `TEMPORARY_ABSENCE`.

```mermaid
sequenceDiagram
  participant ui as welcome-people-into-prison-ui
  participant cs as ConfirmationService
  participant ps as prisoner-search
  participant pa as prison-api
  participant al as ArrivalListener
  ui->>cs: POST /arrivals/{arrivalId}/confirm
  cs->>ps: find prisoner (unless new to prison)
  cs->>pa: create offender, recall or admit on new booking
  pa-->>cs: InmateDetail with bookingId
  cs->>al: arrived(ArrivalEvent)
  al->>al: save ConfirmedArrival and track Arrival event
  cs-->>ui: prisonNumber and location
```

If prison-api returns a 4xx, `propagateClientError` tracks `PrisonApiClientError` and rethrows a `ClientException`. Both steps run in one `@Transactional` method, so a failed save after a successful prison-api call is not compensated (not handled in the code).

## Recording a body scan

`CreateBodyScanService.addBodyScan` reads offender details from prison-api (`GET /api/offenders/{prisonNumber}`; 4xx becomes `NotFoundException`), then posts personal care needs to `/api/bookings/{bookingId}/personal-care-needs` and tracks a `BodyScan` event. Limit status counts personal-care-needs of type `BSCAN` for a calendar year via `POST /api/bookings/offenderNo/personal-care-needs/count` (`LimitStatusService`).
