---
title: HMPPS Prisoner Search
summary: Kotlin/Spring Boot monorepo with a prisoner search REST API and an indexer that keeps an OpenSearch prisoner index in sync with NOMIS and HMPPS domain events.
order: 0
sources:
  - README.md
  - settings.gradle.kts
  - hmpps-prisoner-search-indexer/README.md
---

# HMPPS Prisoner Search

This repository holds the HMPPS Prisoner Search system as a Gradle multi-project build. `hmpps-prisoner-search` is a REST API that searches prisoner records held in an OpenSearch index (`prisoner-search`). `hmpps-prisoner-search-indexer` keeps that index current by consuming NOMIS offender events and HMPPS domain events from SQS. It enriches each prisoner with data from incentives, alerts, restricted patients, complexity of need, CSRA and the prison register.

The indexer also publishes `prisoner-offender-search.prisoner.*` domain events when prisoner data changes. It runs scheduled batch refreshes as Kubernetes cronjobs and exposes admin endpoints for maintenance. A `common` module shares the `Prisoner` document model between the two apps.

Main technologies: Kotlin, Spring Boot, Java 25, Spring Data OpenSearch, AWS SQS/SNS via `hmpps-sqs-spring-boot-starter`, PostgreSQL with Flyway (indexer), Helm on Cloud Platform, GitHub Actions.

```mermaid
flowchart LR
  clients["HMPPS services"] -->|"REST"| search["hmpps-prisoner-search"]
  search --> os[("OpenSearch prisoner-search")]
  nomis["NOMIS events and Prison API"] --> indexer["hmpps-prisoner-search-indexer"]
  domain["Domain events and APIs"] --> indexer
  indexer --> os
  indexer --> pg[("PostgreSQL")]
  indexer -->|"prisoner-offender-search.* events"| topic["domainevents SNS"]
```

## Pages

- [Architecture](architecture.md): context and container views, design decisions and directory layout.
- [Interfaces](interfaces.md): HTTP endpoints, published and consumed events, upstream services, datastores and configuration names.
- [Indexer](components/indexer.md): event handling, document update strategy, batch jobs and domain event emission.
- [Search API](components/search-api.md): search resources, role model, result limits and attribute search.
- [Common module](components/common.md): shared Prisoner model, index name and SearchClient.
- [Runtime flows](flows.md): sequence diagrams for event sync, domain event enrichment, index refresh and search.
- [Data model](data-model.md): OpenSearch document ownership and PostgreSQL tables.
- [Development](development.md): build, local run, CI/CD, Helm deployment and configuration.
- [Glossary](glossary.md): project and domain terms.
