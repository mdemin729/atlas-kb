---
title: Runtime flows
summary: Sequence diagrams for a NOMIS movement sync with asynchronous projection refresh, a prisoner merge, and the intended outbox event publication.
order: 70
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/sync/internal/ExternalMovementSync.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/internal/InternalEventEmitter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/service/PrisonerMergedHandler.kt
  - person-location-choreography.mermaid
---

# Runtime flows

## 1. Movement sync and projection refresh

```mermaid
sequenceDiagram
  participant nomis as Sync client
  participant api as SyncController
  participant svc as ExternalMovementSync
  participant db as PostgreSQL
  participant q as SQS internalevents
  participant lis as InternalEventListener
  participant ref as RefreshExternalMovementIntervals
  nomis->>api: PUT /sync/external-movements/{personIdentifier}
  api->>svc: sync(personIdentifier, request)
  svc->>db: upsert external_movement
  svc->>svc: publish RefreshPersonMovementIntervals (Spring event)
  svc-->>nomis: 200 ReferenceId
  Note over svc,q: after commit only
  svc->>q: InternalEventEmitter sendMessageBatch
  q->>lis: deliver message
  lis->>ref: execute(event)
  ref->>db: read movements, existing projections
  ref->>db: merge intervals, stays, episodes, journeys
```

The HTTP response is returned before projections are updated, so read endpoints can briefly lag. If the transaction rolls back no message is sent.

## 2. Prisoner merged

```mermaid
sequenceDiagram
  participant sns as SNS hmppseventtopic
  participant q as SQS hmppsdomaineventsqueue
  participant l as DomainEventListener
  participant h as PrisonerMergedHandler
  participant db as PostgreSQL
  participant mig as prisoner-nomis-migration
  sns->>q: prison-offender-events.prisoner.merged
  q->>l: handleDomainEvent
  l->>h: handle(PrisonerMerged)
  h->>db: repoint series and movements from removedNomsNumber to nomsNumber
  h->>mig: PUT /migrate/person-location/repair/{nomsNumber}
  h->>mig: PUT /migrate/person-location/repair/{removedNomsNumber}
  mig->>h: later PUT /resync/external-movements/{personIdentifier}
```

The final arrow is inferred from the design (repair leads to a resync); the callback is not visible in this repository. Nothing is repointed or requested when the removed number has no data.

## 3. Intended outbox publication

`person-location-choreography.mermaid` describes: API transaction inserts the entity change and an `hmpps_domain_event` row; a poller selects unpublished rows, publishes them to SNS and marks them published; downstream consumers call back to this API for current state. The persistence half (`EntityInterceptor`) and the relay (`DomainEventPublisher`) exist, but no caller invokes the relay and no producer emits events at this commit; see [Events](components/events.md).
