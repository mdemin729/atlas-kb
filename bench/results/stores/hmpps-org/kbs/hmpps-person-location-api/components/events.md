---
title: Events and messaging
summary: Inbound HMPPS domain events, the internal refresh queue, merge and booking-moved handling, and the transactional outbox for outbound events.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/domain/DomainEvent.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/domain/DomainEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/domain/DomainEventPublisher.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/internal/InternalEventEmitter.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/event/internal/InternalEventListener.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/persistence/EntityInterceptor.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/service/PrisonerMergedHandler.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/service/BookingMovedHandler.kt
---

# Events and messaging

Three separate mechanisms live under `event/`.

## 1. Inbound domain events (`hmppsdomaineventsqueue`)

`DomainEventListener.handleDomainEvent` (`event/domain/DomainEventListener.kt:20`) is an `@SqsListener` on queue id `hmppsdomaineventsqueue` (factory `hmppsQueueContainerFactoryProxy`). The SNS envelope is `Notification`; the `message` is deserialised polymorphically by `eventType` (`DomainEvent.kt`):

| eventType | Class | Handled? |
|---|---|---|
| `prison-offender-events.prisoner.merged` | `PrisonerMerged` (`removedNomsNumber`, `nomsNumber`) | Yes, `PrisonerMergedHandler` |
| `prison-offender-events.prisoner.booking.moved` | `BookingMoved` (`bookingId`, `movedFromNomsNumber`, `movedToNomsNumber`, ...) | Yes, `BookingMovedHandler` |
| `prisoner-offender-search.prisoner.updated` | `PrisonerUpdated` | Parsed, ignored |
| `prison-offender-search.prisoner.received` | `PrisonerReceived` | Parsed, ignored |

Both handlers re-point `custodial_series` and `external_movement` rows to the surviving person identifier in one transaction (`applyPerson`), then call `MigrationClient.requestRepair(personIdentifier)` for each affected person. The repair is `PUT /migrate/person-location/repair/{personIdentifier}` on `prisoner-nomis-migration`, which will re-sync data back through the `/resync` endpoint (the comment in `PrisonerMergedHandler` notes the repair also refreshes episodes and stays). `BookingMovedHandler` does nothing when the series is no longer owned by `movedFromNomsNumber`. Exceptions are sent to Sentry and rethrown so SQS retries then dead-letters.

## 2. Internal refresh events (`internalevents`)

`InternalEvent` (sealed, discriminator `type`): `person.external-movement-intervals.refresh` (`RefreshPersonMovementIntervals(personIdentifier, refreshFrom)`) and `all.external-movement-intervals.refresh` (`RefreshAllMovementIntervals`).

- Services publish them as Spring application events inside their transaction.
- `InternalEventEmitter.publishInternalEvent` is `@Async` + `@TransactionalEventListener(AFTER_COMMIT)` so the message is only queued once data is committed; it sends SQS batches of 10 with retry (`DEFAULT_RETRY_POLICY`).
- `InternalEventListener` consumes the queue and runs `RefreshExternalMovementIntervals` or `RefreshAllIntervals` (see [Timeline projection](timeline-projection.md)).

Each listener sets a fresh `RequestContext` and clears it in `finally`.

## 3. Transactional outbox for outbound events

- `EntityInterceptor` (Hibernate `Interceptor`) inspects entities implementing `DomainEventProducer` on persist, dirty flush and remove, and persists `HmppsDomainEvent` rows (`hmpps_domain_event`). The row is created as already `published` when the request context is `migratingData` (the resync path) or the producer sets `publish=false`. A per-thread key set de-duplicates `(entityId, eventType)` within a transaction and suppresses events for an entity that already emitted a `*.migrated` event.
- `DomainEventPublisher.publishUnpublishedEvents` reads unpublished rows ordered by id (batch size `service.domain-events.batch-size`, default 10), publishes an SNS `PublishBatch` to topic id `hmppseventtopic` with an `eventType` message attribute, then marks them published, all in one transaction. `service.domain-events.poll-interval` is `PT0.1s`.
- **Gap:** at this commit nothing invokes `publishUnpublishedEvents`, `pollInterval` is not referenced by code, and no entity overrides `initialEvents()/domainEvents()/deletionEvents()`. `person-location-choreography.mermaid` documents the intended design (an outbox poller publishing e.g. `person.period-of-custody.commenced`), but that event type does not exist in code yet.

## Operational notes

Both queues have DLQs; the Helm chart enables a DLQ retry cronjob (weekday 07:00-19:59 every 30 min) and blocks `/queue-admin/retry-all-dlqs` at ingress while leaving it unauthenticated inside the cluster (`config/SecurityConfig.kt`).
