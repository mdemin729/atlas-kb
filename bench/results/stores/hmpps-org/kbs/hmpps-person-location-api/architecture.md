---
title: Architecture
summary: C4-style context, container and component view of hmpps-person-location-api, with key design decisions and a map from directories to responsibilities.
order: 10
sources:
  - src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi/PersonLocationApi.kt
  - src/main/resources/application.yml
  - helm_deploy/hmpps-person-location-api/values.yaml
  - person-location-choreography.mermaid
  - build.gradle.kts
---

# Architecture

`hmpps-person-location-api` is a single deployable Spring Boot (Kotlin) service. It stores the history of a person's arrivals at and departures from prisons (`external_movement`) and derives from it a queryable model of custody: periods of custody (episodes), prison stays, journeys and gap-free movement intervals. Its data is fed from NOMIS (the legacy prison system) by a sync/migration process, and it is kept consistent with NOMIS merge and booking-move events.

## Context view

```mermaid
flowchart LR
  nomisSync["prisoner-nomis-migration (legacy sync client)"]
  consumers["Integration clients (read periods and timeline)"]
  auth["HMPPS Auth (OAuth2 / JWKS)"]
  subgraph svc["hmpps-person-location-api"]
    api["Spring Boot service"]
  end
  db[("PostgreSQL person_location")]
  sns["SNS topic hmppseventtopic"]
  domq["SQS hmppsdomaineventsqueue"]
  intq["SQS internalevents"]
  nomisSync -->|"PUT/GET/DELETE /sync, /resync, GET /reconciliation"| api
  consumers -->|"GET /integrations/people/..."| api
  api -->|"validate JWT, fetch client token"| auth
  api --> db
  sns --> domq
  domq -->|"merged, booking moved"| api
  api <-->|"refresh requests"| intq
  api -->|"PUT /migrate/person-location/repair/{id}"| nomisSync
```

External parties:

- **Legacy sync client** (callers with role `ROLE_PERSON_LOCATION__SYNC__RW`): pushes movements and custodial series from NOMIS. The service calls back to `prisoner-nomis-migration` (`MigrationClient`) to request a "repair" after a merge or booking move.
- **Integration clients** (role `ROLE_PERSON_LOCATION__PERIOD_OF_CUSTODY__RO`): read periods of custody and timelines.
- **HMPPS Auth**: issues and validates tokens (`integration.hmpps-auth.url`).
- **HMPPS domain events** (SNS topic `hmppseventtopic`): the service subscribes a queue to it and reacts to prisoner merge / booking-moved events.

## Containers and components

There is one runtime container (the JVM app, 2 replicas per `helm_deploy/hmpps-person-location-api/values.yaml`) plus its PostgreSQL database and AWS SNS/SQS resources.

```mermaid
flowchart TD
  subgraph web["HTTP layer"]
    epc["EpisodeController"]
    tlc["TimelineController"]
    syc["SyncController / ResyncController / ReconciliationController"]
  end
  subgraph svcs["Services"]
    ret["RetrieveEpisodes / RetrieveTimeline"]
    sync["CustodialSeriesSync / ExternalMovementSync / ExternalMovementsResync"]
    refresh["RefreshExternalMovementIntervals / RefreshAllIntervals"]
    handlers["PrisonerMergedHandler / BookingMovedHandler"]
  end
  subgraph ev["Events"]
    dl["DomainEventListener"]
    il["InternalEventListener"]
    ie["InternalEventEmitter"]
    dp["DomainEventPublisher (outbox relay)"]
  end
  subgraph pers["Persistence"]
    ent["JPA entities + Envers audit"]
    ei["EntityInterceptor"]
    proj["ProjectedTimeline / DeduplicatedMovement"]
  end
  epc --> ret
  tlc --> ret
  syc --> sync
  sync -->|"Spring event"| ie
  ie --> il
  il --> refresh
  refresh --> proj
  refresh --> ent
  dl --> handlers
  handlers --> ent
  ei --> ent
  dp --> ent
```

See [Timeline projection](components/timeline-projection.md), [Events and messaging](components/events.md), [Sync API](components/sync-api.md) and [Data model](data-model.md).

## Key design decisions

- **Movements are the source of truth; everything else is a projection.** Only `external_movement` (and `custodial_series`) are written by sync. `custodial_episode`, `prison_stay`, `external_journey` and `movement_interval` are recomputed from movements by `RefreshExternalMovementIntervals` (`src/main/kotlin/.../service/RefreshExternalMovementIntervals.kt`). This lets the service tolerate out-of-order and duplicated NOMIS data (recent commits: "Improve resilience for out of order refresh", "Check arrival->departure sequence").
- **Asynchronous refresh via SQS.** A sync write publishes a `RefreshPersonMovementIntervals` Spring event; `InternalEventEmitter` sends it to the `internalevents` queue only `AFTER_COMMIT` (`event/internal/InternalEventEmitter.kt`), and `InternalEventListener` processes it. Reads are therefore eventually consistent with syncs.
- **Database-enforced non-overlap.** Projection tables use `tsrange` generated columns with GiST exclusion constraints per `person_identifier` (`V0_5__movement_interval.sql`), so an incorrect projection fails rather than silently overlapping.
- **Transactional outbox for domain events.** `EntityInterceptor` writes `hmpps_domain_event` rows in the same transaction as entity changes; `DomainEventPublisher` relays unpublished rows to SNS in batches (see `person-location-choreography.mermaid` for the intended choreography). **Caveat:** in this commit nothing calls `DomainEventPublisher.publishUnpublishedEvents()` and no entity overrides the `DomainEventProducer` event methods, so no outbound events are produced yet (not determined from the repository whether this lives elsewhere).
- **Audit everywhere.** Hibernate Envers (`*_audit` tables plus `audit_revision` with source DPS/NOMIS, username, caseload) records who changed what; `RequestContext` carries this per request/message.
- **Standard HMPPS stack.** `hmpps-kotlin-spring-boot-starter` (security, error handling), `hmpps-sqs-spring-boot-starter` (queues/topics), springdoc OpenAPI, Sentry and Application Insights; virtual threads are enabled (`spring.threads.virtual.enabled`).

## Directory layout

| Path (under `src/main/kotlin/uk/gov/justice/digital/hmpps/personlocationapi`) | Responsibility |
|---|---|
| `controller/` | Read APIs: `EpisodeController`, `TimelineController` |
| `sync/`, `sync/internal/` | Sync/resync/reconciliation controllers, DTOs, and sync services |
| `service/` | Retrieval services, refresh of projections, merge and booking-moved handlers |
| `event/domain/` | HMPPS domain event types, SQS listener, SNS publisher |
| `event/internal/` | Internal refresh events, emitter and listener |
| `persistence/`, `persistence/entities/`, `persistence/values/` | JPA entities, repositories, projection logic, value objects (`Location`, `MovementReason`, `ExternalReference`) |
| `model/` | API response models and "Apply" actions applied to entities |
| `integration/nomis/` | `MigrationClient` (WebClient to prisoner-nomis-migration) |
| `config/`, `access/`, `context/`, `exception/` | Security, WebClient, OpenAPI, Sentry, roles, request context, error handling |
| `src/main/resources/db/schema/` | Flyway migrations `V0_1`..`V0_8` |
| `helm_deploy/` | Helm values per environment |
