---
title: hmpps-person-location-api
summary: Kotlin Spring Boot service that stores NOMIS prisoner movements and derives periods of custody, prison stays and timelines, exposed via REST and kept in sync via SQS events.
order: 0
sources:
  - README.md
  - build.gradle.kts
  - src/main/resources/application.yml
---

# hmpps-person-location-api

This is a HMPPS (Ministry of Justice) microservice that records where a person in custody has been. It stores external movements (arrivals at and departures from prisons) synced from NOMIS, and derives from them periods of custody, prison stays, journeys and non-overlapping movement intervals. Other services read the result through `/integrations/people/{personIdentifier}/...` endpoints.

Data arrives through a role-protected sync API used by the NOMIS migration tooling. The service also reacts to prisoner merge and booking-moved domain events, and asks `prisoner-nomis-migration` to repair affected people. Derived data is rebuilt asynchronously through an internal SQS queue. An outbox for publishing domain events exists, but nothing triggers it at this commit.

The README is mostly template boilerplate. Technologies: Kotlin 2.4, JDK 25, Spring Boot, Spring Data JPA, Hibernate Envers, Flyway, PostgreSQL, AWS SNS/SQS through `hmpps-sqs-spring-boot-starter`, springdoc, Sentry, Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  sync["NOMIS sync client"] -->|"/sync /resync /reconciliation"| api["hmpps-person-location-api"]
  readers["Integration clients"] -->|"/integrations/people"| api
  api --> db[("PostgreSQL")]
  topic["SNS hmppseventtopic"] --> queue["SQS hmppsdomaineventsqueue"] --> api
  api <--> internalq["SQS internalevents"]
  api -->|"repair"| mig["prisoner-nomis-migration"]
  api --> auth["HMPPS Auth"]
```

## Pages

- [Architecture](architecture.md): context, components, design decisions and directory layout.
- [Interfaces](interfaces.md): endpoints, queues, events, services and configuration crossing the repository boundary.
- [Timeline projection](components/timeline-projection.md): how movements become intervals, episodes, stays and journeys.
- [Events and messaging](components/events.md): inbound domain events, internal refresh queue and the outbox.
- [Sync, resync and reconciliation API](components/sync-api.md): how NOMIS data is pushed in and verified.
- [Data model](data-model.md): PostgreSQL tables, audit and migrations.
- [Runtime flows](flows.md): sequence diagrams for sync, merge and outbox publication.
- [Development and deployment](development.md): build, run, test, CI/CD and environments.
- [Glossary](glossary.md): domain terminology.
