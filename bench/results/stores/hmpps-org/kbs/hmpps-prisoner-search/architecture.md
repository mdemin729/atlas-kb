---
title: Architecture
summary: C4-style context and container view of the hmpps-prisoner-search Gradle monorepo (search API, indexer, common library), with design decisions and directory mapping.
order: 10
sources:
  - settings.gradle.kts
  - hmpps-prisoner-search/build.gradle.kts
  - hmpps-prisoner-search-indexer/build.gradle.kts
  - hmpps-prisoner-search-indexer/src/main/resources/application.yml
  - hmpps-prisoner-search/src/main/resources/application.yml
  - common/src/main/kotlin/uk/gov/justice/digital/hmpps/prisonersearch/common/config/OpenSearchIndexConfiguration.kt
---

# Architecture

The repository is a Gradle multi-project build (`settings.gradle.kts`) with three subprojects:

| Subproject | Role | Spring application name |
|---|---|---|
| `hmpps-prisoner-search` | Read-only REST search API over the prisoner OpenSearch index | `hmpps-prisoner-search` |
| `hmpps-prisoner-search-indexer` | Keeps the index in sync with NOMIS/domain events, publishes domain events, runs batch refresh jobs | `hmpps-prisoner-search-indexer` |
| `common` | Shared library: the `Prisoner` document model, index name, `SearchClient` | (library, no app) |

## Context view

```mermaid
flowchart LR
  consumers["HMPPS client services and users<br/>(JWT with search roles)"]
  subgraph repo["hmpps-prisoner-search repository"]
    search["hmpps-prisoner-search<br/>(search API)"]
    indexer["hmpps-prisoner-search-indexer"]
  end
  os[("OpenSearch<br/>index prisoner-search")]
  pg[("PostgreSQL<br/>indexer DB")]
  sns["SNS domainevents topic<br/>and SQS queues"]
  auth["HMPPS Auth"]
  nomis["Prison API / NOMIS prisoner API"]
  domain["Domain APIs: incentives, alerts, restricted patients,<br/>complexity of need, CSRA, prison register"]

  consumers -->|"REST search"| search
  search -->|"query"| os
  search -->|"alert types"| domain
  indexer -->|"upsert documents"| os
  indexer --> pg
  sns -->|"offender + domain events"| indexer
  indexer -->|"publishes prisoner-offender-search.* events"| sns
  indexer -->|"fetch booking data"| nomis
  indexer -->|"fetch enrichment"| domain
  search -->|"validate JWT, client creds"| auth
  indexer -->|"validate JWT, client creds"| auth
```

## Container / component view

```mermaid
flowchart TD
  subgraph common["common (library)"]
    model["model.Prisoner + nested types"]
    idx["OpenSearchIndexConfiguration.PRISONER_INDEX"]
    sc["SearchClient"]
  end
  subgraph searchApp["hmpps-prisoner-search"]
    res["resource/* controllers"]
    svc["services/* (criteria to OpenSearch queries)"]
    attr["services/attributesearch"]
  end
  subgraph idxApp["hmpps-prisoner-search-indexer"]
    lst["listeners/* (SQS)"]
    sync["PrisonerSynchroniserService"]
    repo["PrisonerRepository"]
    emit["HmppsDomainEventEmitter"]
    batch["BatchManager + RefreshIndexService"]
    adm["resource/* admin endpoints"]
  end
  res --> svc --> sc
  svc --> attr
  lst --> sync
  batch --> sync
  adm --> sync
  sync --> repo
  sync --> emit
  searchApp --> common
  idxApp --> common
```

Details: [search API](components/search-api.md), [indexer](components/indexer.md), [common module](components/common.md).

## Key design decisions

- **Separate read and write apps.** The search API never writes to OpenSearch; only the indexer does. They share only the `common` module, so the document schema (`Prisoner`) is the contract between them.
- **Event-driven index, with a safety net.** Changes arrive via SQS queues subscribed to NOMIS offender events and HMPPS domain events (`hmpps-prisoner-search-indexer/src/main/kotlin/.../listeners/`). Scheduled full/active refreshes (Kubernetes cronjobs invoking `BatchManager`) correct any drift; `COMPARE_INDEX_SIZE` monitors it.
- **Optimistic concurrency.** `PrisonerRepository.doUpdate` uses `ifSeqNo`/`ifPrimaryTerm` from the document read, so concurrent updates fail and are retried via the DLQ.
- **Partial updates by data source.** NOMIS-sourced updates strip "domain fields" (incentive, CSRA, restricted patient, alerts, complexity of need) before writing (`removeDomainFields` in `PrisonerRepository.kt`), so each source owns its own slice of the document.
- **Change detection drives events.** Domain events (`prisoner-offender-search.prisoner.updated` etc.) are only emitted when OpenSearch reports the document actually changed; diffs are also stored in PostgreSQL.
- **Generated API clients.** The indexer generates Kotlin WebClient models from the OpenAPI specs of dependency services at build time (`build.gradle.kts` `ModelConfiguration` list) instead of hand-written DTOs.
- **Feature flag for CSRA source.** `csra.from-csra-api` switches CSRA from Prison API to the CSRA service per environment (on in dev only per `values-dev.yaml`).

## Directory layout

| Path | Contents |
|---|---|
| `common/` | Shared model and `SearchClient` |
| `hmpps-prisoner-search/` | Search API sources, `helm_deploy/`, `Dockerfile` |
| `hmpps-prisoner-search-indexer/` | Indexer sources, Flyway migrations (`src/main/resources/db/migration`), `async-api.yml`, docs (`*.md`), `helm_deploy/` |
| `.github/workflows/` | `pipeline-search.yml`, `pipeline-indexer.yml`, security scans, smoke test |
| `docker-compose*.yml` | Local dependencies (localstack, etc.) |

Technology: Kotlin, Spring Boot (WebFlux client + MVC controllers), Java 25 toolchain, Spring Data OpenSearch, hmpps-kotlin-spring-boot-starter, hmpps-sqs-spring-boot-starter, Flyway/PostgreSQL (indexer only), Application Insights.
