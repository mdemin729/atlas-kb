---
title: Micronaut Data
summary: Micronaut Data is a Gradle monorepo of libraries that compile repository interfaces into precomputed queries and execute them through JDBC, R2DBC, Hibernate JPA, MongoDB or Azure Cosmos DB.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
---

# Micronaut Data

Micronaut Data (version 5.2.5, group `io.micronaut.data`) is a database access toolkit for Micronaut. Developers declare `@Repository` interfaces; an annotation processor (`data-processor`) analyses each method at compile time and stores the query and parameter bindings as annotation metadata. At run time a thin layer (`data-runtime`'s `DataIntroductionAdvice` and `DataInterceptor`s) just executes the stored query against a backend. The README's stated goals are no reflection or runtime proxies, no runtime query translation, a compile-time entity model and compile-time type safety.

The repository is a multi-module build of libraries, not a service. Backends are separate modules: JDBC, R2DBC, Hibernate JPA and Hibernate Reactive, MongoDB and Azure Cosmos DB, plus Spring Data and Jakarta Data compatibility, a shared connection/transaction layer, test compatibility kits, documentation examples and benchmarks.

Main technologies: Java (CI on 25), Kotlin/Groovy support, Gradle with Micronaut build plugins, ANTLR, Micronaut core/AOP/serde, Jakarta Persistence, Jakarta Data, Hibernate, Testcontainers.

```mermaid
flowchart LR
    app["Micronaut application<br/>@Repository interfaces"]
    proc["data-processor<br/>(compile time)"]
    rt["data-runtime + backend module"]
    db[("JDBC / R2DBC / MongoDB / Cosmos DB")]
    app -->|"annotation processing"| proc
    proc -->|"query metadata"| app
    app -->|"calls at run time"| rt
    rt --> db
```

## Pages

- [Architecture](architecture.md) - module map, design decisions, directory layout.
- [Interfaces](interfaces.md) - published artifacts and annotations, consumed libraries and databases.
- [Annotation processor](components/processor.md) - how repositories are turned into queries at compile time.
- [Model and runtime](components/model-and-runtime.md) - public API in `data-model` and the interceptor runtime in `data-runtime`.
- [Transactions and connections](components/transactions-and-connections.md) - `data-connection` / `data-tx` abstractions and implementations.
- [Backends](components/backends.md) - JDBC, R2DBC, Hibernate, MongoDB, Cosmos DB and Spring modules.
- [Technology Compatibility Kit](components/data-tck.md) - `data-tck` shared entities, repositories and abstract specs that backends extend.
- [Documentation examples](components/doc-examples.md) - `doc-examples/*` sample apps embedded in the guide and run as tests.
- [Flows](flows.md) - compile-time processing and run-time method execution sequences.
- [Development](development.md) - build, test, CI, release, TCKs.
- [Glossary](glossary.md) - project-specific terms.
