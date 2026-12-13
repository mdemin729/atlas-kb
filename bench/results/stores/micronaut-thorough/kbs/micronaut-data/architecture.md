---
title: Architecture
summary: Module map of the Micronaut Data Gradle monorepo - compile-time processor, runtime layer, per-backend implementations, key design decisions and directory layout.
order: 10
sources:
  - settings.gradle
  - gradle.properties
  - README.md
  - src/main/docs/guide/howItWorks.adoc
  - data-processor/build.gradle
  - data-runtime/build.gradle
  - data-jdbc/build.gradle
  - data-runtime/src/main/java/io/micronaut/data/runtime/intercept/DataIntroductionAdvice.java
  - data-tck/build.gradle
  - doc-examples
---

# Architecture

Micronaut Data (`rootProject.name = 'data-parent'`, group `io.micronaut.data`, version `5.2.5` in `gradle.properties`) is a multi-module Gradle build that publishes a set of libraries. There is no deployable service: applications add the libraries to their classpath (runtime) and `micronaut-data-processor` to their annotation-processor path (compile time).

## Context view

```mermaid
flowchart LR
    dev["Application developer<br/>(writes @Repository interfaces)"]
    subgraph md["micronaut-data (this repo)"]
        proc["Compile-time:<br/>data-processor"]
        rt["Run-time:<br/>data-runtime + backend module"]
    end
    core["Micronaut core<br/>(inject, aop, TypeElementVisitor)"]
    libs["Micronaut modules<br/>(sql, r2dbc, mongo, serde, spring, multitenancy, azure)"]
    dbs[("Databases:<br/>JDBC / R2DBC / MongoDB / Azure Cosmos DB")]
    ext["Specs: Jakarta Persistence, Jakarta Data,<br/>Spring Data, Hibernate"]
    dev --> proc
    dev --> rt
    proc --> core
    rt --> core
    rt --> libs
    rt --> ext
    rt --> dbs
```

The system's users are Micronaut application developers. External systems are the databases reached through the backend modules, and other Micronaut projects (versions come from imported catalogs in `settings.gradle`: `micronaut-sql`, `micronaut-r2dbc`, `micronaut-mongo`, `micronaut-serde`, `micronaut-spring`, `micronaut-multitenancy`, `micronaut-reactor`, `micronaut-rxjava3`, `micronaut-validation`, ...).

## Module view

```mermaid
flowchart TD
    model["data-model<br/>annotations, query builders, repository interfaces"]
    proc["data-processor<br/>RepositoryTypeElementVisitor"]
    docmodel["data-document-model<br/>MongoQueryBuilder, Cosmos query model"]
    docproc["data-document-processor"]
    conn["data-connection"]
    tx["data-tx"]
    rt["data-runtime<br/>DataIntroductionAdvice, interceptors"]
    jpa["data-jpa"]
    jdbc["data-jdbc (+ tx-jdbc, connection-jdbc)"]
    hib["data-hibernate-jpa (+ tx-hibernate, connection-hibernate, hibernate-reactive)"]
    r2["data-r2dbc"]
    mongo["data-mongodb"]
    cosmos["data-azure-cosmos"]
    spring["data-spring, data-spring-jdbc, data-spring-jpa"]
    tx --> conn
    rt --> model
    rt --> tx
    proc --> model
    docproc --> proc
    docproc --> docmodel
    docmodel --> model
    jpa --> rt
    jdbc --> rt
    hib --> jpa
    hib --> rt
    r2 --> rt
    mongo --> rt
    mongo --> docmodel
    mongo --> conn
    cosmos --> rt
    cosmos --> docmodel
    spring --> rt
```

| Module | Role | Detail page |
|---|---|---|
| `data-model` | Annotations (`@Repository`, `@MappedEntity`, `@Query`, ...), repository interfaces (`CrudRepository`, `PageableRepository`), `RepositoryOperations`, persistent-entity model, SQL/JPA-QL query builders | [Model and runtime](components/model-and-runtime.md) |
| `data-processor` | Annotation processing: matches repository methods, builds queries at compile time | [Annotation processor](components/processor.md) |
| `data-runtime` | `DataIntroductionAdvice`, the `Default*Interceptor` classes, `DataConfiguration`, type conversion, multitenancy | [Model and runtime](components/model-and-runtime.md) |
| `data-connection`, `data-tx` (+ `-jdbc`, `-hibernate` variants) | Connection and transaction abstraction independent of Spring | [Transactions and connections](components/transactions-and-connections.md) |
| `data-jdbc`, `data-r2dbc`, `data-hibernate-jpa`, `data-hibernate-reactive`, `data-mongodb`, `data-azure-cosmos`, `data-jpa` | Backend implementations of `RepositoryOperations` | [Backends](components/backends.md) |
| `data-document-model`, `data-document-processor` | Shared document-store (Mongo, Cosmos) query generation and processing | [Backends](components/backends.md) |
| `data-spring*` | Spring Data / Spring transaction compatibility | [Backends](components/backends.md) |
| `data-tck` | Shared entities, repositories and abstract Spock specs reused by every SQL-style backend's tests | [Technology Compatibility Kit](components/data-tck.md) |
| `data-document-tck`, `jakarta-data-tck/*` | Test compatibility kits for document stores and Jakarta Data | [Development](development.md) |
| `data-jpa-metamodel-processor` | Separate processor generating JPA static metamodel (`JpaMetamodelProcessor`) | [Annotation processor](components/processor.md) |
| `data-bom` | Bill of materials for all published modules (`-tck` modules are excluded, see comment in `settings.gradle`) | - |
| `doc-examples/*` | Runnable documentation samples (Java/Groovy/Kotlin/Python) per backend; embedded in the user guide and run as tests; not published | [Documentation examples](components/doc-examples.md) |
| `benchmarks/*`, `test-annotation-processor-java`, `test-suite-data-jdbc-sqlite` | JMH benchmarks and test suites; not published | [Development](development.md) |

## Key design decisions

- **Compile-time query computation.** `README.md` states the goals: no runtime reflection or proxies, no runtime query-method parsing, compile-time type safety. `RepositoryTypeElementVisitor` (a `TypeElementVisitor<Repository, Object>`) visits every `@Repository` interface and annotates each method with the query, parameter bindings and the `DataInterceptor` class to run. Repository methods that cannot be implemented fail compilation.
- **One query model, many dialects.** Method names and parameters are converted into a criteria query (`PersistentEntityCriteriaQuery`), then a configured `QueryBuilder` renders it: `SqlQueryBuilder` (JDBC/R2DBC, per `Dialect`), `JpaQueryBuilder` (Hibernate), `MongoQueryBuilder` (document stores). See `src/main/docs/guide/howItWorks.adoc`.
- **Thin runtime via Introduction Advice.** `DataIntroductionAdvice` (`@InterceptorBean(Repository.class)`, `@Prototype`) is the only advice; it resolves a `DataInterceptor` per method and dispatches by return type (synchronous, `CompletionStage`, reactive `Publisher`).
- **Backend selected by a stereotype annotation.** `@JdbcRepository` is `@RepositoryConfiguration(queryBuilder = SqlQueryBuilder.class, operations = JdbcRepositoryOperations.class, ...)` (`data-jdbc/.../annotation/JdbcRepository.java`). The operations bean is looked up by datasource name through `DefaultRepositoryOperationsRegistry`.
- **Own transaction/connection layer.** `data-connection` and `data-tx` define `ConnectionOperations` / `TransactionOperations` so that transactions work without Spring; `data-spring*` adapts to Spring's APIs.
- **Shared test kits.** Backends test against `data-tck` repositories and services so that behaviour is consistent across databases.

## Constraints

- Java toolchain: CI builds on Java 25 (`.github/workflows/gradle.yml`); Kotlin modules use `io.micronaut.build.internal.data-kotlin`.
- Tests need Docker (Testcontainers via Micronaut Test Resources, `CONTRIBUTING.md`).
- `data-processor` uses ANTLR (`antlr` plugin) to generate a parser in package `io.micronaut.data.jq` (`data-processor/build.gradle`).

## Directory layout

| Path | Contents |
|---|---|
| `data-*/src/main/java` | Module sources; packages follow `io.micronaut.data.<area>` (and `io.micronaut.transaction` in `data-tx`) |
| `data-processor/src/main/resources/META-INF/services` | ServiceLoader registrations for `MethodMatcher`, `TypeElementVisitor`, `AnnotationMapper`, `PackageElementVisitor` |
| `src/main/docs/guide` | AsciiDoc user guide (`howItWorks.adoc`, `repository.adoc`, `hibernate.adoc`, `mongo.adoc`, ...) |
| `doc-examples`, `benchmarks`, `jakarta-data-tck` | Examples, benchmarks, Jakarta Data TCK runners |
| `.github/workflows` | CI, release, snapshot publishing, GraalVM native tests |
| `.agents`, `.clinerules` | Contributor guidance for AI coding tools (not part of the product) |
