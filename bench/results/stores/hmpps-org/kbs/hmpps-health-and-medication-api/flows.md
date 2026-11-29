---
title: Runtime flows
summary: Sequence diagrams for updating diet and allergy data, smoker status, location refresh from domain events, merge handling and subject access requests.
order: 30
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/service/PrisonerHealthService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/service/PrisonerLocationService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/service/event
  - src/main/kotlin/uk/gov/justice/digital/hmpps/healthandmedication/service/SubjectAccessRequestService.kt
---
# Runtime flows

## Update diet and allergy data

`PUT /prisoners/{prisonerNumber}/diet-and-allergy` replaces all lists in one transaction.

```mermaid
sequenceDiagram
  participant c as Client
  participant r as HealthAndMedicationResource
  participant s as PrisonerHealthService
  participant ps as Prisoner Search
  participant db as PostgreSQL
  participant sns as SNS hmppseventtopic
  c->>r: PUT diet-and-allergy (RW role)
  r->>s: updateDietAndAllergyData
  s->>ps: GET /prisoner/{prisonerNumber} (current location)
  s->>db: load health or create new (validates prisoner exists)
  s->>s: replace lists, update field history and metadata
  s->>db: save
  alt any field changed
    s->>sns: publish dietary.information.updated
  end
  s-->>c: DietAndAllergyResponse
```

Notes: reference-data IDs are resolved via `toReferenceDataCode`; the record's `location` is overwritten with the Prisoner Search value; the event is skipped when `changedFields` is empty or `events.publish` is false (`PrisonerHealthService.kt:200`, `DomainEventService.kt:15`).

## Smoker status

`updateSmokerStatus` maps `SMOKER_YES/VAPER/NO` to `Y/V/N` and calls Prison API `PUT /api/offenders/{offenderNo}/smoker` using the caller's username-aware token. Nothing is stored locally and no event is published. Failures become `DownstreamServiceException`.

## Location refresh from domain events

```mermaid
sequenceDiagram
  participant q as SQS hmppsdomaineventsqueue
  participant l as DomainEventsListener
  participant h as Handler
  participant loc as PrisonerLocationService
  participant ps as Prisoner Search
  participant pa as Prison API
  participant db as PostgreSQL
  q->>l: Notification
  l->>h: route by eventType
  h->>loc: updateLocationDataToLatest
  loc->>db: has dietary data for prisoner?
  alt prisoner.received or released
    loc->>ps: GET prisoner
  else cell.move
    loc->>ps: GET prisoner (admission date)
    loc->>pa: GET offender (assigned living unit)
  end
  loc->>db: save PrisonerLocation
```

Location is only refreshed for prisoners who already have dietary data (`findAllPrisonersWithDietaryNeeds`). The top-level location is the part of the cell name before the first `-`.

## Prisoner merge

1. `prison-offender-events.prisoner.merged` arrives; `PrisonerMergedHandler` checks whether the `removedNomsNumber` record has any diet, allergy or catering data and, if so, adds the span event `diet-and-allergy-merge-incomplete`. Data is not moved automatically.
2. The `pendingMergeToPrisonerNumber` link on the child is how a record is associated with its parent. Where this column gets set is not determined from the handlers read here (not set by the handler).
3. `PUT /prisoners/{prisonerNumber}/merge-completion`: for each pending child, history rows are re-pointed to the parent with `mergedAt`/`mergedFrom`, and the child is soft-deleted with reason `Merged into <parent>`.

## Subject access request

`SubjectAccessRequestService.getPrisonContentFor`: finds the main record (following pending-merge links), collects all PRNs in the merge group, gathers `FieldHistory` in the date range (default 1970-01-01 to 3000-01-01), translates reference IDs to descriptions (`UNKNOWN_REFERENCE_DATA_DESCRIPTION` fallback), and returns newest first. No data returns `null` (204). Smoker data is excluded since it lives in NOMIS.
