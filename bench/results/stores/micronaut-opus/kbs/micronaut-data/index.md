---
title: Micronaut Data knowledge base
summary: Micronaut Data - a JVM database-access toolkit that compiles repository-interface queries ahead of time and runs them on JDBC, R2DBC, Hibernate JPA/Reactive, MongoDB or Azure Cosmos DB.
order: 0
sources:
  - README.md
  - settings.gradle
  - gradle.properties
  - gradle/libs.versions.toml
---

# Micronaut Data knowledge base

Micronaut Data (`micronaut-projects/micronaut-data`, version `5.2.5`, Maven group `io.micronaut.data`) is a **database-access library for Micronaut applications**. Developers declare repository interfaces (`@Repository`, `@JdbcRepository`, `@MongoRepository`, …) and entity classes. Micronaut Data's **annotation processor** works out the query for every repository method **at compile time**: SQL, JPA-QL, MongoDB JSON or Cosmos SQL. It stores the query in the bean's annotation metadata and fails compilation if a method cannot be implemented. At run time a thin layer of AOP introduction advice and per-operation interceptors runs these precomputed queries. There is no reflection, no runtime proxies and no parsing of method names (`README.md`).

The repository is a multi-module Gradle build. It contains the core (`data-model`, `data-processor`, `data-runtime`), transaction and connection management (`data-tx*`, `data-connection*`), and back ends for **JDBC**, **R2DBC**, **Hibernate JPA**, **Hibernate Reactive**, **MongoDB** and **Azure Cosmos DB**. It also has Spring Data/Spring TX compatibility modules, shared test kits (TCKs, including the Jakarta Data TCK), documentation example applications and JMH benchmarks. Nothing here is deployed as a service. The output is a set of Maven artifacts plus a BOM.

Main technologies: Java (with Kotlin and Groovy sources and tests), Micronaut 5 (DI, AOP, bean introspection, annotation processing), Gradle with Micronaut build plugins, ANTLR 4 (Jakarta Query grammar), Reactor, Hibernate ORM, the R2DBC SPI, the MongoDB driver, the Azure Cosmos SDK, micronaut-serde, Spock/JUnit 5, Micronaut Test Resources (Testcontainers), and GraalVM native image.

## Context

```mermaid
flowchart LR
    dev["Application developer"]
    subgraph mnData["Micronaut Data (this repository)"]
        proc["Annotation processors<br/>data-processor, data-document-processor"]
        rt["Runtime<br/>data-model, data-runtime, data-tx, data-connection"]
        be["Back ends<br/>jdbc, r2dbc, hibernate-jpa, hibernate-reactive,<br/>mongodb, azure-cosmos"]
    end
    mn["Micronaut Core and modules<br/>micronaut-sql, micronaut-r2dbc, micronaut-mongo,<br/>micronaut-azure, micronaut-serde"]
    dbs["Databases<br/>Postgres, MySQL, MariaDB, Oracle, SQL Server,<br/>H2, SQLite, MongoDB, Cosmos DB"]
    dev -->|"writes repositories and entities"| proc
    proc -->|"precomputed queries as annotation metadata"| rt
    rt --> be
    be -->|"uses clients and DataSources from"| mn
    be -->|"queries"| dbs
```

## Pages

- [Architecture](architecture.md): C4-style view of Micronaut Data. Covers the compile-time processor, the model/runtime core, the pluggable JDBC/R2DBC/JPA/MongoDB/Cosmos back ends, the tx/connection layers, and how Gradle modules map to them.
- [Interfaces](interfaces.md): Everything that crosses the repository boundary. Lists the `io.micronaut.data` Maven artifacts and public APIs it publishes, and the libraries, databases and configuration it consumes.
- [Runtime and compile-time flows](flows.md): Sequence diagrams for compiling a repository method, running a JDBC finder call, a `@Transactional` save, and data-source/tenant routing of a repository call.
- [Annotation processor](components/annotation-processor.md): How `data-processor` turns `@Repository` interface methods into queries at compile time. Covers visitors, the `MethodMatcher` chain, type roles, dialects, Jakarta Data JQ parsing and the `@DataMethod` output.
- [Model and runtime core](components/model-and-runtime.md): `data-model` (annotations, repository interfaces, `RepositoryOperations` SPI, query builders) and `data-runtime` (`DataIntroductionAdvice`, interceptors, mappers, entity events, multi-tenancy, `micronaut.data` config).
- [SQL back ends (JDBC and R2DBC)](components/sql-backends.md): `@JdbcRepository`/`@R2dbcRepository`, operations beans per `DataSource`/`ConnectionFactory`, dialect-specific behaviour, vector and JSON support, schema generation and `datasources.*` configuration.
- [JPA and Hibernate back ends](components/jpa-hibernate.md): JPA-QL generated at compile time, `HibernateJpaOperations` per `DataSource`, Hibernate Reactive per `SessionFactory`, the `jpa.<name>.reactive` switch, and the Hibernate tx/connection modules.
- [Document back ends (MongoDB and Azure Cosmos DB)](components/document-backends.md): `@MongoRepository`/`@CosmosRepository`, query builders, serde-based BSON/JSON mapping, operations per `MongoClient`, sync vs reactive driver selection, and their configuration.
- [Transactions, connections and Spring interop](components/transactions-and-connections.md): `@Transactional`/`TransactionOperations` (sync, async, reactive), `@Connectable`/`ConnectionOperations`, JDBC/Hibernate implementations, Oracle sessionless/recoverable transactions, and the `data-spring*` adapters.
- [Development, build and CI](development.md): Gradle convention plugins, JDK 25/GraalVM, Testcontainers-based test resources, TCK modules, doc examples, benchmarks, and the GitHub Actions CI/release pipeline.
- [Glossary](glossary.md): Micronaut Data terms such as introduction advice, `@DataMethod`, type role, stereotype, `RepositoryOperations`, stored/prepared query, dialect, TCK and sessionless transaction.
