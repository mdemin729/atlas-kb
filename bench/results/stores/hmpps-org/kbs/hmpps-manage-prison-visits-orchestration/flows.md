---
title: Runtime flows
summary: Sequence diagrams for booking a visit via application then book, handling a prisoner-released domain event, and ingesting an external-system visit write event.
order: 40
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/controller/OrchestrationApplicationsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/controller/OrchestrationVisitsController.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/DomainEventListenerService.kt
  - src/main/kotlin/uk/gov/justice/digital/hmpps/hmppsmanageprisonvisitsorchestration/service/VisitFromExternalSystemEventListenerService.kt
---
# Runtime flows

## 1. Booking a visit (application, then book)

Route names come from the controllers; the exact request bodies and the extra composition done in the services were not traced in depth.

```mermaid
sequenceDiagram
  participant ui as Visits UI
  participant orch as Orchestration API
  participant vs as visit-scheduler
  ui->>orch: GET /visit-sessions/available
  orch->>vs: fetch sessions for prisoner
  ui->>orch: POST /visits/application/slot/reserve
  orch->>vs: create application
  ui->>orch: PUT /visits/{applicationReference}/book
  orch->>vs: book application
  vs-->>orch: visit
  orch-->>ui: visit
```

Changing an existing booking uses `PUT /visits/application/{bookingReference}/change` to create a new application, then `PUT /visits/{applicationReference}/update`. Cancelling uses `PUT /visits/{reference}/cancel`.

## 2. Domain event: prisoner released

```mermaid
sequenceDiagram
  participant sns as SNS domainevents
  participant q as SQS prisonvisitsevents
  participant l as DomainEventListenerService
  participant n as PrisonerReleasedNotifier
  participant vs as visit-scheduler
  sns->>q: Notification (eventType prisoner.released)
  q->>l: onDomainEvent(rawMessage)
  l->>l: feature switch check
  l->>n: getBean(eventType).process
  n->>n: validate PrisonerReleasedInfo
  n->>vs: processPrisonerReleased
  alt processing throws
    l-->>q: rethrow so message is retried then DLQ
  end
```

The visit-scheduler owns the logic for flagging affected visits; the orchestration service validates and relays.

## 3. External system writes a visit

```mermaid
sequenceDiagram
  participant ext as External system
  participant q as SQS prisonvisitswriteevents
  participant l as VisitFromExternalSystemEventListenerService
  participant vs as visit-scheduler
  ext->>q: VisitCreated or VisitUpdated or VisitCancelled
  q->>l: onEventReceived
  l->>vs: create/update/cancel VisitFromExternalSystem
```

The publisher is not identified in this repository.
